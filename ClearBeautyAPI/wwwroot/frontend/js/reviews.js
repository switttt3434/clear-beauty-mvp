window.ClearBeautyReviews = (function () {
    const api = "/api/reviews";

    async function getSummary() {
        // Для каталога запрашиваем общие оценки мастеров без текста каждого отзыва.
        const response = await fetch(api + "/summary", { cache: "no-store" });
        if (!response.ok) throw new Error("Не удалось загрузить рейтинг");
        const rows = await response.json();
        return new Map(rows.map(row => [String(row.masterId), row]));
    }

    function applySummary(masters, summary) {
        return masters.map(master => {
            const row = summary.get(String(master.id ?? master.Id));
            return { ...master, rating: row?.rating ?? null, reviewsCount: row?.reviewsCount ?? 0 };
        });
    }

    function reviewUrl(master) {
        return api + "/" + encodeURIComponent(master.id);
    }

    function loginUrl(master) {
        const next = "master_profile.html?id=" + encodeURIComponent(master.id) + "#reviews";
        // Требуется повторный вход после обновления проекта (старая сессия была только в браузере).
        return "auth.html?reauth=1&next=" + encodeURIComponent(next);
    }

    function showGate(container, master, message) {
        container.innerHTML = '<div class="review-auth-gate"><p></p><a class="review-login-link">Войти в аккаунт</a></div>';
        container.querySelector("p").textContent = message;
        container.querySelector("a").href = loginUrl(master);
    }

    function showBookingGate(container, message) {
        container.innerHTML = '<div class="review-auth-gate"><p></p><a class="review-login-link" href="#booking">Записаться к мастеру</a></div>';
        container.querySelector("p").textContent = message;
    }

    async function hasVisitedMaster(userId, master) {
        const masterId = String(master.id ?? master.Id);
        const response = await fetch(`/api/bookings/user/${encodeURIComponent(userId)}`, { cache: "no-store" });
        if (!response.ok) return false;
        const payload = await response.json();
        const bookings = Array.isArray(payload) ? payload : [];
        const active = bookings.filter(b => String(b.status ?? b.Status ?? "").toLowerCase() !== "cancelled");
        if (!active.length) return false;

        // Сверяем карточку мастера с данными каталога, чтобы найти визиты к нему.
        const mastersResponse = await fetch("/api/masters", { cache: "no-store" });
        if (!mastersResponse.ok) return false;
        const masters = await mastersResponse.json();
        const serviceToMaster = new Map();
        for (const item of masters) {
            const mid = String(item.id ?? item.Id);
            for (const service of item.services ?? item.Services ?? []) {
                const sid = Number(service.id ?? service.Id);
                if (!Number.isNaN(sid)) serviceToMaster.set(sid, mid);
            }
        }

        return active.some(booking => {
            const sid = Number(booking.serviceId ?? booking.ServiceId);
            return serviceToMaster.get(sid) === masterId;
        });
    }

    function updateSummary(reviews) {
        const ratingEl = document.getElementById("master-rating-summary");
        const title = document.getElementById("master-reviews-title");
        if (title) title.textContent = "Отзывы (" + reviews.length + ")";
        if (!ratingEl) return;

        ratingEl.replaceChildren();
        const label = document.createElement("span");
        if (!reviews.length) {
            label.textContent = "Пока нет оценок";
        } else {
            const rating = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
            const stars = document.createElement("b");
            const filled = Math.round(rating);
            stars.textContent = "★".repeat(filled) + "☆".repeat(5 - filled);
            stars.setAttribute("aria-hidden", "true");
            label.textContent = rating.toFixed(1) + " / 5 · " + reviews.length + " отзывов";
            ratingEl.appendChild(stars);
        }
        ratingEl.appendChild(label);
    }

    function renderList(list, reviews) {
        list.replaceChildren();
        if (!reviews.length) {
            const empty = document.createElement("p");
            empty.className = "review-empty";
            empty.textContent = "Отзывов пока нет. Станьте первым!";
            list.appendChild(empty);
        }
        for (const review of reviews) {
            const card = document.createElement("article");
            card.className = "master-review";
            card.innerHTML = '<div class="master-review-top"><span class="master-review-name"></span><time class="master-review-date"></time></div><div class="master-review-stars"></div><p class="master-review-text"></p>';
            // textContent не позволяет выполнить HTML, введённый в отзыве.
            card.querySelector(".master-review-name").textContent = review.clientName;
            const date = card.querySelector("time");
            date.dateTime = review.createdAt;
            date.textContent = new Date(review.createdAt).toLocaleDateString("ru-RU");
            const stars = Math.max(0, Math.min(5, Number(review.rating) || 0));
            const starEl = card.querySelector(".master-review-stars");
            starEl.textContent = "★".repeat(stars) + "☆".repeat(5 - stars);
            starEl.setAttribute("aria-label", "Оценка " + stars + " из 5");
            card.querySelector(".master-review-text").textContent = review.text;
            list.appendChild(card);
        }
        updateSummary(reviews);
    }

    async function loadReviews(master, list) {
        const response = await fetch(reviewUrl(master), { cache: "no-store" });
        if (!response.ok) throw new Error("Не удалось загрузить отзывы.");
        const reviews = await response.json();
        renderList(list, reviews);
        return reviews;
    }

    function renderForm(container, master, user, onAdded) {
        container.innerHTML = `
            <form class="review-form">
                <div class="review-form-heading">
                    <strong>Оставить отзыв</strong>
                    <span class="review-author"></span>
                </div>
                <fieldset class="review-rating-field">
                    <legend>Ваша оценка</legend>
                    <div class="review-star-picker" role="radiogroup" aria-label="Ваша оценка">
                        ${[1, 2, 3, 4, 5].map(n => `
                            <label class="review-star">
                                <input type="radio" name="rating" value="${n}" required aria-label="${n} из 5">
                                <span aria-hidden="true">☆</span>
                            </label>`).join("")}
                    </div>
                </fieldset>
                <label class="review-text-label">Ваш отзыв
                    <textarea name="text" rows="4" maxlength="1000" required placeholder="Расскажите о своём опыте…"></textarea>
                </label>
                <div class="review-form-footer">
                    <span class="review-feedback" role="status" aria-live="polite"></span>
                    <button class="master-booking-submit review-submit" type="submit">Опубликовать отзыв</button>
                </div>
            </form>`;

        const form = container.querySelector("form");
        form.querySelector(".review-author").textContent = "Отзыв от имени: " + user.name;
        const feedback = form.querySelector(".review-feedback");
        const button = form.querySelector("button");
        const options = [...form.querySelectorAll("input[name=rating]")];
        function paintStars() {
            const value = Number(options.find(input => input.checked)?.value || 0);
            options.forEach(input => {
                input.nextElementSibling.textContent = Number(input.value) <= value ? "★" : "☆";
            });
        }
        options.forEach(input => input.addEventListener("change", paintStars));

        form.addEventListener("submit", async event => {
            event.preventDefault();
            if (button.disabled) return;
            const data = new FormData(form);
            const rating = Number(data.get("rating"));
            const text = String(data.get("text") || "").trim();
            if (!rating || !text) {
                feedback.textContent = "Выберите оценку и напишите отзыв.";
                feedback.classList.add("review-error");
                return;
            }
            button.disabled = true;
            feedback.textContent = "Публикуем…";
            feedback.classList.remove("review-error");
            try {
                // Отправляем оценку и текст для выбранного мастера.
                const response = await fetch(reviewUrl(master), {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ rating, text, expectedUserId: user.id })
                });
                if (response.status === 401) {
                    showGate(container, master, "Сеанс закончился. Войдите снова, чтобы оставить отзыв.");
                    return;
                }
                if (response.status === 403) {
                    const body = await response.json().catch(() => ({}));
                    showBookingGate(container, body.message || "Отзыв можно оставить после записи к этому мастеру.");
                    return;
                }
                if (!response.ok) {
                    const body = await response.json().catch(() => ({}));
                    throw new Error(body.message || "Не удалось опубликовать отзыв. Попробуйте ещё раз.");
                }

                const saved = await response.json();
                form.reset();
                paintStars();
                feedback.textContent = "Отзыв опубликован!";
                await onAdded(saved);
            } catch (error) {
                feedback.textContent = error.message;
                feedback.classList.add("review-error");
            } finally {
                button.disabled = false;
            }
        });
    }

    async function initProfile(master) {
        const container = document.getElementById("review-form-container");
        const list = document.getElementById("master-reviews-list");
        if (!container || !list) return;

        let reviews;
        try {
            reviews = await loadReviews(master, list);
        } catch {
            list.innerHTML = '<p class="review-empty review-error">Не удалось загрузить отзывы. Обновите страницу позже.</p>';
            document.getElementById("master-rating-summary").textContent = "Рейтинг недоступен";
            return;
        }

        const current = window.ClearBeautyAuth && ClearBeautyAuth.getCurrentUser();
        if (!current) {
            showGate(container, master, "Чтобы оставить отзыв, войдите в свой аккаунт.");
            return;
        }
        if (current.role === "admin") {
            showGate(container, master, "Для публикации отзыва войдите в обычный аккаунт.");
            return;
        }

        try {
            // Проверка настоящей серверной сессии, а не только localStorage.
            const response = await fetch("/api/auth/me", { cache: "no-store" });
            if (!response.ok) {
                showGate(container, master, "Подтвердите вход в аккаунт, чтобы оставить отзыв.");
                return;
            }
            const verifiedUser = await response.json();
            if (String(verifiedUser.id) !== String(current.id)) {
                showGate(container, master, "Подтвердите вход в свой аккаунт.");
                return;
            }
            if (String(master.id).startsWith("local-") && String(master.id) === `local-${verifiedUser.id}`) {
                showBookingGate(container, "Нельзя оставить отзыв самому себе.");
                return;
            }
            const visited = await hasVisitedMaster(verifiedUser.id, master);
            if (!visited) {
                showBookingGate(container, "Отзыв можно оставить после записи к этому мастеру.");
                return;
            }
            renderForm(container, master, verifiedUser, async saved => {
                // Сразу показываем сохранённый сервером отзыв, затем обновляем данные.
                reviews = [saved, ...reviews];
                renderList(list, reviews);
                try { reviews = await loadReviews(master, list); } catch { /* уже отображён сохранённый отзыв */ }
            });
        } catch {
            showGate(container, master, "Не удалось проверить вход. Попробуйте войти снова.");
        }
    }

    return { getSummary, applySummary, initProfile };
})();
