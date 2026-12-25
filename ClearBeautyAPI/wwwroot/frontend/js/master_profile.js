document.addEventListener("DOMContentLoaded", async function () {
    const container = document.getElementById("master-profile");
    if (!container) return;

    const masterId = new URLSearchParams(location.search).get("id") || localStorage.getItem("selectedMasterId");
    if (!masterId) {
        container.innerHTML = `<div class="master-profile-empty"><h2>Мастер не найден</h2><a href="index.html">Вернуться</a></div>`;
        return;
    }

    container.innerHTML = "<p>Загрузка профиля...</p>";

    try {
        const master = await loadMaster(masterId);
        const photoUrl = master.imageUrl
            || (window.ClearBeautyImages
                ? ClearBeautyImages.resolveMasterPhoto(master)
                : "images/masters/master-01.jpg");
        const portfolioItems = (master.portfolio && master.portfolio.length)
            ? master.portfolio.map(p => (typeof p === "string" ? p : (p.imageUrl || p)))
            : (window.ClearBeautyImages
                ? ClearBeautyImages.portfolioFor(master.specialization, master.id)
                : ["images/offers/manicure.jpg", "images/offers/haircut.jpg", "images/offers/face-care.jpg"]);

        const servicesHTML = (master.services || []).length
            ? (master.services || []).map(s => `
            <div class="master-service-item">
                <div class="master-service-name">${escapeHtml(s.name)}</div>
                <div class="master-service-details">
                    <span class="master-service-duration">${Number(s.durationMinutes) || 0} мин</span>
                    <span class="master-service-price">${Number(s.price) || 0} ₽</span>
                </div>
            </div>`).join("")
            : '<p style="color:#888;">Услуги пока не добавлены.</p>';

        const portfolioHTML = portfolioItems.length
            ? portfolioItems.map(src => `
            <div class="master-portfolio-item"><img src="${escapeAttr(src)}" alt="Работа"></div>`).join("")
            : '<p style="color:#888;">Портфолио пока пусто.</p>';

        const isOwn = window.ClearBeautyAuth && ClearBeautyAuth.isMaster()
            && window.ClearBeautyMasterData
            && ClearBeautyMasterData.getCurrent()
            && (String(ClearBeautyMasterData.getCurrent().id) === String(master.id)
                || (master.userId != null && String(master.userId) === String(ClearBeautyAuth.getCurrentUser()?.id)));

        container.innerHTML = `
            <section class="master-profile-main">
                <div><img src="${escapeAttr(photoUrl)}" alt="${escapeAttr(master.name)}" class="master-profile-photo" onerror="this.src='images/masters/master-01.jpg'"></div>
                <div class="master-profile-info">
                    <div class="master-profile-name-row">
                        <h1 class="master-profile-name">${escapeHtml(master.name)}</h1>
                        <button class="favorite master-profile-favorite" type="button" data-favorite="${escapeAttr(master.id)}"></button>
                    </div>
                    <div class="master-profile-specialty">${escapeHtml(master.specialization || "Бьюти-мастер")}</div>
                    <div class="master-profile-rating" id="master-rating-summary"><span>Загрузка рейтинга…</span></div>
                    <p class="master-profile-description">${escapeHtml(master.description || "Описание скоро появится.")}</p>
                    ${master.experience ? `<div class="master-profile-experience">Опыт работы: <strong>${escapeHtml(master.experience)}</strong></div>` : ""}
                    ${isOwn ? '<p style="margin-top:12px;"><a href="master_cabinet.html" style="color:#71569f;font-weight:600;">Редактировать профиль</a></p>' : ""}
                </div>
            </section>
            <section class="profile-section">
                <h2 class="profile-section-title">Место работы</h2>
                <div class="master-workplace">
                    <div class="master-workplace-name">${escapeHtml(master.salon || master.district || "Салон / частный мастер")}</div>
                    <div class="master-workplace-address">📍 ${escapeHtml([master.district, master.address].filter(Boolean).join(", ") || "Адрес не указан")}</div>
                </div>
            </section>
            <section class="profile-section">
                <h2 class="profile-section-title">Услуги и цены</h2>
                <div class="master-services-list">${servicesHTML}</div>
            </section>
            <section class="profile-section">
                <h2 class="profile-section-title">Работы мастера</h2>
                <div class="master-portfolio">${portfolioHTML}</div>
            </section>
            <section class="profile-section" id="reviews">
                <h2 class="profile-section-title" id="master-reviews-title">Отзывы</h2>
                <div id="review-form-container"></div>
                <div class="master-reviews" id="master-reviews-list" aria-live="polite">
                    <p class="review-empty">Загрузка отзывов…</p>
                </div>
            </section>
            <section class="profile-section master-booking" id="booking">
                <h2 class="profile-section-title">Запись к мастеру</h2>
                ${renderBookingBlock(master)}
            </section>
        `;

        bindBookingForm(master);
        bindFavoriteButton(master);
        ClearBeautyReviews.initProfile(master);
        if (location.hash === "#reviews") {
            document.getElementById("reviews")?.scrollIntoView();
        }
    } catch (error) {
        container.innerHTML = `<div class="master-profile-empty"><h2>Ошибка</h2><p>${escapeHtml(error.message)}</p></div>`;
    }
});

async function loadMaster(masterId) {
    const local = String(masterId).startsWith("local-") && window.ClearBeautyMasterData && ClearBeautyMasterData.getById(masterId);
    if (local) {
        // Старые ссылки с local-id переводим на реальную карточку из Neon.
        // Для анкеты из браузера ищем карточку в базе по номеру пользователя.
        const res = await fetch(`/api/masters/by-user/${encodeURIComponent(local.userId)}`);
        if (res.ok) return res.json();
        if (res.status === 404) return ClearBeautyMasterData.toCatalogItem(local);
        throw new Error("Не удалось загрузить карточку мастера из базы.");
    }

    const response = await fetch(`/api/masters/${encodeURIComponent(masterId)}`);
    if (!response.ok) throw new Error("Мастер не найден");
    return response.json();
}

function escapeHtml(value) {
    return String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/"/g, "&quot;");
}

function escapeAttr(value) {
    return escapeHtml(value);
}

async function bindFavoriteButton(master) {
    const button = document.querySelector(".master-profile-favorite");
    if (!button || !window.ClearBeautyFavorites || !window.ClearBeautyCards) return;

    const id = String(master.id);
    let selected = false;
    let busy = false;

    const paint = () => {
        ClearBeautyCards.setHeart(button, selected);
        button.disabled = busy;
    };

    try {
        const ids = await ClearBeautyFavorites.getIds();
        selected = ids.has(id);
    } catch (error) {
        ClearBeautyFavorites.handleError(error);
    }
    paint();

    button.addEventListener("click", async event => {
        event.preventDefault();
        event.stopPropagation();
        if (busy) return;
        if (!ClearBeautyFavorites.accountId()) {
            location.href = ClearBeautyFavorites.loginUrl();
            return;
        }

        busy = true;
        paint();
        try {
            if (selected) {
                await ClearBeautyFavorites.remove(id);
                selected = false;
            } else {
                await ClearBeautyFavorites.add(id);
                selected = true;
            }
        } catch (error) {
            ClearBeautyFavorites.handleError(error);
        } finally {
            busy = false;
            paint();
        }
    });
}

function renderBookingBlock(master) {
    if (master.isLocalMaster) {
        return '<div class="booking-auth-gate">Онлайн-запись станет доступна после сохранения профиля мастера в базе данных.</div>';
    }
    const loggedIn = window.ClearBeautyAuth && ClearBeautyAuth.isLoggedIn();
    if (!loggedIn) {
        const next = "master_profile.html";
        const authUrl = window.ClearBeautyAuth
            ? ClearBeautyAuth.authPageUrl(next)
            : ("auth.html?next=" + encodeURIComponent(next));
        return `
            <div class="booking-auth-gate">
                Вы не вошли в аккаунт. Запись к мастеру доступна только после авторизации.
                <br><a href="${authUrl}">Войти или зарегистрироваться</a>
            </div>`;
    }

    const user = ClearBeautyAuth.getCurrentUser() || {};
    const name = [user.firstName, user.lastName].filter(Boolean).join(" ");
    const phone = user.phone || "";
    const services = master.services || [];

    if (!services.length) {
        return '<div class="booking-auth-gate">У этого мастера пока нет услуг для записи.</div>';
    }

    return `
        <form class="master-booking-form" id="master-booking-form">
            <label>Услуга
                <select id="booking-service" required>
                    <option value="">Выберите услугу</option>
                    ${services.map(s => `<option value="${s.id}">${escapeHtml(s.name)} — ${Number(s.price) || 0} ₽</option>`).join("")}
                </select>
            </label>
            <label>Дата <input type="date" id="booking-date" required></label>
            <label>Время
                <select id="booking-time" required>
                    <option>10:00</option><option>11:00</option><option>12:00</option>
                    <option>13:00</option><option>14:00</option><option>15:00</option>
                    <option>16:00</option><option>17:00</option><option>18:00</option>
                </select>
            </label>
            <label>Ваше имя <input type="text" id="booking-name" required value="${escapeAttr(name)}"></label>
            <label>Телефон <input type="tel" id="booking-phone" required value="${escapeAttr(phone)}"></label>
            <button type="submit" class="master-booking-submit">Подтвердить запись</button>
        </form>`;
}

function bindBookingForm(master) {
    const form = document.getElementById("master-booking-form");
    if (!form) return;

    const dateInput = document.getElementById("booking-date");
    const timeSelect = document.getElementById("booking-time");
    const submitBtn = form.querySelector(".master-booking-submit");

    const today = new Date();
    dateInput.min = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().split("T")[0];

    // Загружаем занятые часы мастера на выбранную дату и блокируем их в списке
    async function loadBusySlots() {
        const dateValue = dateInput.value;
        if (!dateValue || !master?.id) return;

        try {
            // Получаем занятые часы и переводим время в часовой пояс браузера.
            const res = await fetch(
                `/api/bookings/busy-slots?masterId=${encodeURIComponent(master.id)}&date=${encodeURIComponent(dateValue)}`,
                { credentials: "include" }
            );
            if (!res.ok) return;

            const busyList = await res.json();
            const busyHours = new Set(
                (Array.isArray(busyList) ? busyList : [])
                    .map(iso => new Date(iso))
                    .filter(d => {
                        const localDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
                        return localDate === dateValue;
                    })
                    .map(d => `${String(d.getHours()).padStart(2, "0")}:00`)
            );


            let firstAvailable = null;
            timeSelect.querySelectorAll("option").forEach(opt => {
                const slot = opt.value || opt.textContent.replace(" (занято)", "").trim();
                opt.value = slot;
                const isBusy = busyHours.has(slot);
                opt.disabled = isBusy;
                opt.textContent = isBusy ? `${slot} (занято)` : slot;
                if (!isBusy && !firstAvailable) firstAvailable = slot;
            });

            if (timeSelect.selectedOptions[0]?.disabled) {
                timeSelect.value = firstAvailable || "";
            }
        } catch (err) {
            console.warn("Не удалось загрузить занятые слоты:", err);
        }
    }

    // При смене даты заново проверяем свободное время.
    dateInput.addEventListener("change", loadBusySlots);

    form.addEventListener("submit", async function (e) {
        e.preventDefault();

        const serviceId = parseInt(document.getElementById("booking-service").value, 10);
        const bookingDate = dateInput.value;
        const bookingTime = timeSelect.value;
        const clientName = document.getElementById("booking-name").value;
        const clientPhone = document.getElementById("booking-phone").value;

        if (!serviceId || !bookingDate || !bookingTime) {
            alert("Заполните все поля и выберите свободное время.");
            return;
        }

        const user = window.ClearBeautyAuth ? ClearBeautyAuth.getCurrentUser() : null;
        if (!user) {
            alert("Сначала войдите в аккаунт.");
            window.location.href = "auth.html?next=" + encodeURIComponent("master_profile.html");
            return;
        }

        const localDateTime = new Date(`${bookingDate}T${bookingTime}:00`);

        const booking = {
            serviceId: serviceId,
            userId: user.id,
            clientName: clientName,
            clientPhone: clientPhone,
            bookingDate: localDateTime.toISOString()
        };


        // Блокируем повторное нажатие, пока сервер создаёт запись.
        if (submitBtn) submitBtn.disabled = true;
        try {
            const res = await fetch("/api/bookings", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "include",
                body: JSON.stringify(booking)
            });

            if (res.status === 401 || res.status === 403) {
                alert("Войдите заново, чтобы записаться на услугу.");
                location.href = "auth.html?reauth=1&next=" + encodeURIComponent("master_profile.html" + location.search + "#booking");
                return;
            }

            if (res.status === 409) {
                const errData = await res.json().catch(() => ({}));
                alert(errData.message || "На это время мастер уже занят. Выберите другое время.");
                await loadBusySlots();
                return;
            }

            if (!res.ok) {
                const errText = await res.text();
                throw new Error(errText || ("Ошибка сервера: " + res.status));
            }

            const saved = await res.json();
            showBookingSuccess(saved, master, bookingDate, bookingTime);

            // Сохраняем выбранную дату и сразу помечаем записанный час как занятый
            const keepDate = dateInput.value;
            this.reset();
            dateInput.value = keepDate;
            await loadBusySlots();
        } catch (err) {
            alert("Ошибка: " + err.message);
            console.error(err);
        } finally {
            if (submitBtn) submitBtn.disabled = false;
        }
    });
}

// Плашка-подтверждение записи
function showBookingSuccess(saved, master, date, time) {
    const existing = document.querySelector(".booking-success-banner");
    if (existing) existing.remove();

    const banner = document.createElement("div");
    banner.className = "booking-success-banner";
    banner.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        z-index: 9999;
        background: #ffffff;
        border: 1px solid #d6c6eb;
        border-left: 5px solid #71569f;
        border-radius: 12px;
        padding: 18px 22px;
        box-shadow: 0 10px 30px rgba(113, 86, 159, 0.18);
        max-width: 340px;
        font-family: Arial, sans-serif;
    `;
    banner.innerHTML = `
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
            <div style="width:32px;height:32px;border-radius:50%;background:#e9f4ea;color:#6c9a74;display:flex;align-items:center;justify-content:center;font-size:18px;">✓</div>
            <strong style="font-size:14px;color:#302b48;">Вы записаны!</strong>
        </div>
        <div style="font-size:12px;color:#625d76;line-height:1.6;">
            <div><b>Запись №${saved.id}</b></div>
            <div>Мастер: ${escapeHtml(master.name)}</div>
            <div>Дата: ${date} в ${time}</div>
        </div>
        <div style="margin-top:12px;display:flex;gap:8px;">
            <a href="profile_beauty.html" style="flex:1;text-align:center;background:#71569f;color:#fff;padding:8px;border-radius:8px;text-decoration:none;font-size:12px;">В мой профиль</a>
            <button onclick="this.closest('.booking-success-banner').remove()" style="flex:1;background:#f0eafb;color:#71569f;border:none;padding:8px;border-radius:8px;font-size:12px;cursor:pointer;">Закрыть</button>
        </div>
    `;
    document.body.appendChild(banner);

    setTimeout(() => banner.remove(), 15000);
}
