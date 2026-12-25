document.addEventListener("DOMContentLoaded", async function () {
    const root = document.getElementById("master-cabinet");
    if (!root || !window.ClearBeautyAuth || !window.ClearBeautyMasterData) return;

    const user = ClearBeautyAuth.getCurrentUser();
    if (!user) {
        ClearBeautyAuth.requireAuth("master_cabinet.html");
        return;
    }
    if (!ClearBeautyAuth.isMaster(user)) {
        root.innerHTML = `
            <div class="cabinet-guest">
                <h2>Кабинет только для мастеров</h2>
                <p>Зарегистрируйтесь как мастер или войдите в мастер-аккаунт.</p>
                <a class="cabinet-link" href="auth.html?mode=register&next=master_cabinet.html">Регистрация мастера</a>
            </div>`;
        return;
    }

    const numericUserId = Number(user.id);
    if (!Number.isInteger(numericUserId) || numericUserId <= 0) {
        root.innerHTML = `
            <div class="cabinet-guest">
                <h2>Ошибка сессии</h2>
                <p>Выйдите и войдите в аккаунт мастера заново.</p>
                <a class="cabinet-link" href="auth.html?next=master_cabinet.html">Войти заново</a>
            </div>`;
        return;
    }

    let profile = ClearBeautyMasterData.ensureForUser(user);

    try {
        // Ищем карточку по аккаунту мастера: у карточки и пользователя разные номера.
        const res = await fetch(`/api/masters/by-user/${numericUserId}`);
        if (res.ok) {
            const dbMaster = await res.json();
            profile = ClearBeautyMasterData.save({
                ...profile,
                id: dbMaster.id,
                dbId: dbMaster.id,
                userId: numericUserId,
                name: dbMaster.name || profile.name,
                specialization: dbMaster.specialization || "",
                phone: dbMaster.phone || user.phone || "",
                salon: dbMaster.district || profile.salon || "",
                address: dbMaster.address || "",
                description: dbMaster.description || "",
                imageUrl: dbMaster.photoUrl || profile.imageUrl || "",
                services: Array.isArray(dbMaster.services)
                    ? dbMaster.services.map(s => ({
                        id: s.id,
                        name: s.name,
                        durationMinutes: s.durationMinutes || 60,
                        price: s.price || 0
                    }))
                    : profile.services
            });
        }
    } catch (err) {
        console.warn("Не удалось загрузить профиль мастера из БД:", err);
    }

    let services = (profile.services || []).map(s => ({ ...s }));
    let portfolio = (profile.portfolio || []).map(p =>
        typeof p === "string" ? { id: Date.now() + Math.random(), imageUrl: p } : { ...p }
    );
    let imageUrl = profile.imageUrl || "";

    let bookings = [];
    let bookingsLoading = true;
    let bookingsError = "";
    let bookingBusy = false;
    const completionDrafts = new Map();

    function isActiveBooking(b) {
        return b.status !== "cancelled" && b.status !== "completed";
    }

    function unreadCount() {
        return bookings.filter(b => isActiveBooking(b) && !b.masterRead).length;
    }

    function escapeHtml(value) {
        return String(value || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/"/g, "&quot;");
    }

    function formatBookingDate(value) {
        try {
            const d = new Date(value);
            if (Number.isNaN(d.getTime())) return value || "—";
            return d.toLocaleString("ru-RU", {
                day: "numeric",
                month: "long",
                hour: "2-digit",
                minute: "2-digit"
            });
        } catch {
            return value || "—";
        }
    }

    function renderBookings() {
        const unread = unreadCount();
        const cards = bookings.map(b => {
            const id = Number(b.id);
            const completed = b.status === "completed";
            const cancelled = b.status === "cancelled";
            const active = isActiveBooking(b);
            const draft = completionDrafts.get(id);
            const statusText = completed ? "✓ Визит завершён"
                : cancelled ? "Отменена"
                : "Запись подтверждена";
            const statusClass = completed ? "completed" : cancelled ? "cancelled" : "confirmed";
            return `
                <article class="cabinet-booking ${active && !b.masterRead ? "is-unread" : ""}" data-booking-id="${id}">
                    <div class="cabinet-booking-top">
                        <strong>${escapeHtml(b.clientName || "Клиент")}</strong>
                        <span>${escapeHtml(formatBookingDate(b.bookingDate))}</span>
                    </div>
                    <p>${escapeHtml(b.serviceName || "Услуга")}${b.servicePrice != null ? ` · ${Number(b.servicePrice)} ₽` : ""}</p>
                    <p class="cabinet-booking-phone">${escapeHtml(b.clientPhone || "Телефон не указан")}</p>
                    <span class="appointment-status visit-status-${statusClass}">${statusText}</span>
                    ${completed ? `
                        <div class="visit-comment">
                            <strong>Комментарий для клиента</strong>
                            <p>${escapeHtml(b.masterComment || "Комментарий не оставлен")}</p>
                        </div>` : ""}
                    ${active ? `
                        <div class="cabinet-visit-actions">
                            ${!b.masterRead ? `<button type="button" class="cabinet-add-btn" data-mark-read="${id}">Прочитано</button>` : ""}
                            <label class="cabinet-complete-label">
                                <input type="checkbox" data-complete-toggle="${id}" ${draft ? "checked" : ""}>
                                Визит завершён
                            </label>
                        </div>
                        <form class="cabinet-completion-form" data-complete-form="${id}" ${draft ? "" : "hidden"}>
                            <label>Комментарий для клиента (необязательно)
                                <textarea rows="3" maxlength="2000" placeholder="Например, рекомендации после процедуры">${escapeHtml(draft?.comment || "")}</textarea>
                            </label>
                            <p class="cabinet-completion-hint">Комментарий появится в личном кабинете клиента.</p>
                            <button type="submit" class="cabinet-save">Завершить визит</button>
                        </form>` : ""}
                </article>`;
        }).join("");

        return `
            <section class="cabinet-section" id="cabinet-bookings">
                <div class="cabinet-section-head">
                    <h2>Записи клиентов ${unread ? `<span class="cabinet-badge">${unread}</span>` : ""}</h2>
                    <div class="cabinet-head-actions">
                        ${unread ? '<button type="button" class="cabinet-link" id="bookings-mark-all">Отметить все прочитанными</button>' : ""}
                        <button type="button" class="cabinet-link" id="bookings-refresh" ${bookingsLoading || bookingBusy ? "disabled" : ""}>Обновить</button>
                    </div>
                </div>
                ${bookingsError ? '<p class="cabinet-status error" role="alert">' + escapeHtml(bookingsError) + '</p>' : ""}
                ${bookingsLoading && !bookings.length ? '<p class="cabinet-empty">Загрузка записей...</p>'
                    : cards ? '<div class="cabinet-bookings">' + cards + '</div>'
                    : !bookingsError ? '<p class="cabinet-empty">Пока нет записей. Когда клиент запишется на вашу услугу, запись появится здесь.</p>' : ""}
                ${bookingsError.includes("Войдите") ? '<p><a class="cabinet-link" href="auth.html?reauth=1&next=master_cabinet.html">Войти заново</a></p>' : ""}
            </section>`;
    }

    async function bookingRequest(url, options = {}) {
        // Здесь обрабатываем ответы сервера для всех действий с записями.
        const res = await fetch(url, { cache: "no-store", credentials: "same-origin", ...options });
        if (res.status === 401 || res.status === 403) {
            bookings = [];
            completionDrafts.clear();
            throw new Error("Войдите заново в свой аккаунт мастера.");
        }
        if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            throw new Error(data.message || "Не удалось выполнить запрос. Обновите список записей.");
        }
        return res.status === 204 ? null : await res.json();
    }

    function updateBookingSection() {
        const section = document.getElementById("cabinet-bookings");
        if (section) {
            section.outerHTML = renderBookings();
            bindBookingEvents();
        }
        const headerCount = document.getElementById("cabinet-unread-count");
        if (headerCount) {
            headerCount.hidden = !unreadCount();
            headerCount.textContent = unreadCount();
        }
        const link = document.getElementById("cabinet-bookings-link");
        if (link) link.textContent = unreadCount() ? `Записи (${unreadCount()})` : "Записи";
    }

    async function loadBookings() {
        if (bookingBusy) return;
        bookingBusy = true;
        bookingsLoading = true;
        bookingsError = "";
        updateBookingSection();
        try {
            const data = await bookingRequest(`/api/bookings/master/${numericUserId}`);
            bookings = Array.isArray(data) ? data : [];
            for (const id of completionDrafts.keys()) {
                if (!bookings.some(b => b.id === id && isActiveBooking(b))) completionDrafts.delete(id);
            }
        } catch (err) {
            bookingsError = err.message || "Не удалось загрузить записи.";
        } finally {
            bookingBusy = false;
            bookingsLoading = false;
            updateBookingSection();
            ClearBeautyAuth.updateHeader();
        }
    }

    async function mutateBooking(url, options, onSuccess) {
        if (bookingBusy) return;
        bookingBusy = true;
        bookingsError = "";
        const section = document.getElementById("cabinet-bookings");
        section?.querySelectorAll("button, input, textarea").forEach(el => el.disabled = true);
        try {
            const result = await bookingRequest(url, options);
            onSuccess(result);
        } catch (err) {
            bookingsError = err.message || "Не удалось сохранить изменения.";
        } finally {
            bookingBusy = false;
            updateBookingSection();
            ClearBeautyAuth.updateHeader();
        }
    }

    function bindBookingEvents() {
        const section = document.getElementById("cabinet-bookings");
        if (!section) return;
        section.querySelector("#bookings-refresh")?.addEventListener("click", loadBookings);

        section.querySelector("#bookings-mark-all")?.addEventListener("click", () => {
            mutateBooking("/api/bookings/master/read-all", { method: "PATCH" }, () => {
                bookings = bookings.map(b => isActiveBooking(b) ? { ...b, masterRead: true } : b);
            });
        });
        section.querySelectorAll("[data-mark-read]").forEach(button => {
            button.addEventListener("click", () => {
                const id = Number(button.dataset.markRead);
                mutateBooking(`/api/bookings/${id}/read`, { method: "PATCH" }, () => {
                    bookings = bookings.map(b => b.id === id ? { ...b, masterRead: true } : b);
                });
            });
        });
        section.querySelectorAll("[data-complete-toggle]").forEach(checkbox => {
            checkbox.addEventListener("change", () => {
                const id = Number(checkbox.dataset.completeToggle);
                const form = section.querySelector(`[data-complete-form="${id}"]`);
                if (checkbox.checked) {
                    completionDrafts.set(id, { comment: form.querySelector("textarea").value });
                    form.hidden = false;
                    form.querySelector("textarea").focus();
                } else {
                    completionDrafts.delete(id);
                    form.hidden = true;
                }
            });
        });
        section.querySelectorAll("[data-complete-form]").forEach(form => {
            const id = Number(form.dataset.completeForm);
            const input = form.querySelector("textarea");
            input.addEventListener("input", () => completionDrafts.set(id, { comment: input.value }));
            // Каждая форма относится к одному визиту, поэтому изменения отправляем для конкретной записи.
            form.addEventListener("submit", e => {
                e.preventDefault();
                if (!completionDrafts.has(id)) return;
                mutateBooking(`/api/bookings/${id}/complete`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ comment: input.value.trim() })
                }, result => {
                    bookings = bookings.map(b => b.id === id ? result : b);
                    completionDrafts.delete(id);
                });
            });
        });
        if (bookingBusy) section.querySelectorAll("button, input, textarea").forEach(el => el.disabled = true);
    }

    function renderServices() {
        if (!services.length) {
            return '<p style="color:#888;font-size:13px;margin:0 0 8px;">Пока нет услуг — добавьте первую.</p>';
        }
        return services.map((s, index) => `
            <div class="cabinet-service-row">
                <span>${escapeHtml(s.name)}</span>
                <span>${Number(s.durationMinutes) || 0} мин</span>
                <span>${Number(s.price) || 0} ₽</span>
                <button type="button" class="cabinet-remove" data-remove-service="${index}">Удалить</button>
            </div>
        `).join("");
    }

    function renderPortfolio() {
        if (!portfolio.length) {
            return '<p style="grid-column:1/-1;color:#888;font-size:13px;margin:0;">Добавьте фото работ для портфолио.</p>';
        }
        return portfolio.map((item, index) => `
            <div class="cabinet-portfolio-item">
                <img src="${escapeHtml(item.imageUrl)}" alt="Работа">
                <button type="button" data-remove-portfolio="${index}" title="Удалить">×</button>
            </div>
        `).join("");
    }

    function setStatus(message, isError) {
        const el = document.getElementById("cabinet-status");
        if (!el) return;
        el.textContent = message || "";
        el.classList.toggle("error", !!isError);
    }

    function collectProfile() {
        return {
            ...profile,
            userId: numericUserId,
            id: profile.dbId || profile.id || ClearBeautyMasterData.localId(numericUserId),
            name: document.getElementById("cabinet-name").value.trim() || profile.name,
            specialization: document.getElementById("cabinet-spec").value.trim(),
            description: document.getElementById("cabinet-desc").value.trim(),
            experience: document.getElementById("cabinet-exp").value.trim(),
            address: document.getElementById("cabinet-address").value.trim(),
            salon: document.getElementById("cabinet-salon").value.trim(),
            imageUrl,
            services: services.map(s => ({ ...s })),
            portfolio: portfolio.map(p => ({ ...p }))
        };
    }

    async function syncMasterToApi(draft) {
        const payload = {
            userId: numericUserId,
            name: draft.name || "",
            specialization: draft.specialization || "",
            phone: user.phone || draft.phone || "",
            district: draft.salon || draft.district || "",
            address: draft.address || "",
            description: draft.description || "",
            photoUrl: draft.imageUrl || "",
            services: (draft.services || []).map(s => ({
                id: Number.isInteger(Number(s.id)) && Number(s.id) < 2147483647 ? Number(s.id) : null,
                name: s.name,
                durationMinutes: Number(s.durationMinutes) || 60,
                price: Number(s.price) || 0
            }))
        };

        const res = await fetch("/api/masters/sync", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });

        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(res.status === 401 || res.status === 403 ? "Войдите заново в аккаунт мастера." : errData.message || `HTTP ${res.status}`);
        }

        const savedMaster = await res.json();

        if (Array.isArray(savedMaster.services)) {
            services = savedMaster.services.map(s => ({
                id: s.id,
                name: s.name,
                durationMinutes: s.durationMinutes || 60,
                price: s.price || 0
            }));
        }

        profile = ClearBeautyMasterData.save({
            ...draft,
            id: savedMaster.id,
            dbId: savedMaster.id,
            services
        });

        return savedMaster;
    }

    function render() {
        const unread = unreadCount();
        root.innerHTML = `
            <div class="cabinet-head">
                <div>
                    <h1>Кабинет мастера <span class="cabinet-badge" id="cabinet-unread-count" ${unread ? "" : "hidden"}>${unread}</span></h1>
                    <p>Заполните профиль — эти данные увидят клиенты на странице мастера.</p>
                </div>
                <div class="cabinet-head-actions">
                    <a class="cabinet-link" id="cabinet-bookings-link" href="#cabinet-bookings">Записи${unread ? ` (${unread})` : ""}</a>
                    <a class="cabinet-link" href="master_profile.html" id="cabinet-preview">Публичный профиль</a>
                    <button type="button" class="cabinet-save" id="cabinet-save">Сохранить</button>
                </div>
            </div>
            <p class="cabinet-status" id="cabinet-status"></p>

            ${renderBookings()}

            <section class="cabinet-section">
                <h2>О себе</h2>
                <div class="cabinet-grid">
                    <div class="cabinet-photo-box">
                        <img class="cabinet-photo-preview" id="cabinet-photo" src="${escapeHtml(imageUrl || "images/masters/master-01.jpg")}" alt="Фото">
                        <input class="cabinet-file" type="file" id="cabinet-photo-input" accept="image/*">
                    </div>
                    <div class="cabinet-fields">
                        <label>Имя для клиентов
                            <input type="text" id="cabinet-name" value="${escapeHtml(profile.name || "")}" placeholder="Анна Смирнова">
                        </label>
                        <label>Специализация
                            <input type="text" id="cabinet-spec" value="${escapeHtml(profile.specialization || "")}" placeholder="Мастер маникюра">
                        </label>
                        <label>Описание
                            <textarea id="cabinet-desc" placeholder="Расскажите о себе и подходе к работе">${escapeHtml(profile.description || "")}</textarea>
                        </label>
                        <label>Опыт работы
                            <input type="text" id="cabinet-exp" value="${escapeHtml(profile.experience || "")}" placeholder="5 лет">
                        </label>
                    </div>
                </div>
            </section>

            <section class="cabinet-section">
                <h2>Место работы</h2>
                <div class="cabinet-fields">
                    <label>Адрес
                        <input type="text" id="cabinet-address" value="${escapeHtml(profile.address || "")}" placeholder="ул. Тверская, 12">
                    </label>
                    <label>Название салона (необязательно)
                        <input type="text" id="cabinet-salon" value="${escapeHtml(profile.salon || "")}" placeholder="Nail Lab">
                    </label>
                </div>
            </section>

            <section class="cabinet-section">
                <h2>Услуги, время и цены</h2>
                <div class="cabinet-services" id="cabinet-services">${renderServices()}</div>
                <div class="cabinet-inline">
                    <label>Услуга
                        <input type="text" id="service-name" placeholder="Маникюр с покрытием">
                    </label>
                    <label>Минуты
                        <input type="number" id="service-duration" min="5" step="5" value="60">
                    </label>
                    <label>Цена, ₽
                        <input type="number" id="service-price" min="0" step="50" value="1500">
                    </label>
                    <button type="button" class="cabinet-add-btn" id="service-add">Добавить</button>
                </div>
            </section>

            <section class="cabinet-section">
                <h2>Фото работ</h2>
                <div class="cabinet-portfolio" id="cabinet-portfolio">${renderPortfolio()}</div>
                <input class="cabinet-file" type="file" id="portfolio-input" accept="image/*" multiple>
            </section>
        `;

        // После замены содержимого кабинета заново подключаем кнопки и поля.
        bindEvents();
        bindBookingEvents();
    }

    function bindEvents() {
        document.getElementById("cabinet-preview").addEventListener("click", async function (e) {
            e.preventDefault();
            try {
                // Перед просмотром сохраняем форму, чтобы открыть актуальную карточку по номеру из базы.
                const saved = await syncMasterToApi(collectProfile());
                localStorage.setItem("selectedMasterId", String(saved.id));
                location.href = `master_profile.html?id=${encodeURIComponent(saved.id)}`;
            } catch (err) {
                setStatus(err.message || "Сначала сохраните профиль", true);
            }
        });

        document.getElementById("cabinet-save").addEventListener("click", async function () {
            const btn = this;
            btn.disabled = true;
            try {
                await syncMasterToApi(collectProfile());
                render();
                setStatus("Профиль и услуги сохранены в БД");
            } catch (err) {
                setStatus(err.message || "Не удалось сохранить в БД", true);
            } finally {
                btn.disabled = false;
            }
        });

        document.getElementById("cabinet-photo-input").addEventListener("change", async function (e) {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            try {
                imageUrl = await ClearBeautyMasterData.readImageFile(file, 900);
                document.getElementById("cabinet-photo").src = imageUrl;
                setStatus("Фото обновлено — нажмите «Сохранить»");
            } catch (err) {
                setStatus(err.message || "Ошибка загрузки фото", true);
            }
        });

        document.getElementById("service-add").addEventListener("click", function () {
            const name = document.getElementById("service-name").value.trim();
            const durationMinutes = parseInt(document.getElementById("service-duration").value, 10);
            const price = parseInt(document.getElementById("service-price").value, 10);
            if (!name) {
                setStatus("Укажите название услуги", true);
                return;
            }
            services.push({
                id: null,
                name,
                durationMinutes: Number.isFinite(durationMinutes) ? durationMinutes : 60,
                price: Number.isFinite(price) ? price : 0
            });
            document.getElementById("service-name").value = "";
            render();
            setStatus("Услуга добавлена — нажмите «Сохранить»");
        });

        root.querySelectorAll("[data-remove-service]").forEach(btn => {
            btn.addEventListener("click", function () {
                const index = parseInt(btn.getAttribute("data-remove-service"), 10);
                services.splice(index, 1);
                render();
            });
        });

        document.getElementById("portfolio-input").addEventListener("change", async function (e) {
            const files = Array.from(e.target.files || []);
            if (!files.length) return;
            try {
                for (const file of files) {
                    const dataUrl = await ClearBeautyMasterData.readImageFile(file, 1000);
                    portfolio.push({ id: Date.now() + Math.random(), imageUrl: dataUrl });
                }
                render();
                setStatus("Фото работ добавлены — нажмите «Сохранить»");
            } catch (err) {
                setStatus(err.message || "Ошибка загрузки работ", true);
            }
        });

        root.querySelectorAll("[data-remove-portfolio]").forEach(btn => {
            btn.addEventListener("click", function () {
                const index = parseInt(btn.getAttribute("data-remove-portfolio"), 10);
                portfolio.splice(index, 1);
                render();
            });
        });


    }

    render();
    window.addEventListener("focus", loadBookings);
    await loadBookings();
});
