document.addEventListener("DOMContentLoaded", async function () {
    const container = document.getElementById("master-profile");
    if (!container) return;

    const masterId = localStorage.getItem("selectedMasterId");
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

        const reviewsHTML = (master.reviews || []).length
            ? (master.reviews || []).map(r => `
            <div class="master-review">
                <div class="master-review-top">
                    <span class="master-review-name">${escapeHtml(r.clientName)}</span>
                    <span class="master-review-date">${new Date(r.createdAt).toLocaleDateString("ru-RU")}</span>
                </div>
                <div class="master-review-stars">${"★".repeat(r.rating)}${"☆".repeat(5 - r.rating)}</div>
                <div class="master-review-text">${escapeHtml(r.text)}</div>
            </div>`).join("")
            : '<p style="color:#888;">Отзывов пока нет.</p>';

        const rating = parseFloat(master.rating) || 5;
        const stars = "★".repeat(Math.round(rating)) + "☆".repeat(5 - Math.round(rating));
        const isOwn = window.ClearBeautyAuth && ClearBeautyAuth.isMaster()
            && window.ClearBeautyMasterData
            && ClearBeautyMasterData.getCurrent()
            && String(ClearBeautyMasterData.getCurrent().id) === String(master.id);

        container.innerHTML = `
            <section class="master-profile-main">
                <div><img src="${escapeAttr(photoUrl)}" alt="${escapeAttr(master.name)}" class="master-profile-photo" onerror="this.src='images/masters/master-01.jpg'"></div>
                <div class="master-profile-info">
                    <h1 class="master-profile-name">${escapeHtml(master.name)}</h1>
                    <div class="master-profile-specialty">${escapeHtml(master.specialization || "Бьюти-мастер")}</div>
                    <div class="master-profile-rating">${stars} <span>${rating.toFixed(1)} / 5 · ${(master.reviews || []).length} отзывов</span></div>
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
            <section class="profile-section">
                <h2 class="profile-section-title">Отзывы (${(master.reviews || []).length})</h2>
                <div class="master-reviews">${reviewsHTML}</div>
            </section>
            <section class="profile-section master-booking" id="booking">
                <h2 class="profile-section-title">Запись к мастеру</h2>
                ${renderBookingBlock(master)}
            </section>
        `;

        bindBookingForm(master);
    } catch (error) {
        container.innerHTML = `<div class="master-profile-empty"><h2>Ошибка</h2><p>${escapeHtml(error.message)}</p></div>`;
    }
});

async function loadMaster(masterId) {
    const local = window.ClearBeautyMasterData && ClearBeautyMasterData.getById(masterId);
    if (local) return ClearBeautyMasterData.toCatalogItem(local);

    const response = await fetch(`/api/masters/${masterId}`);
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

function renderBookingBlock(master) {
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
    const today = new Date();
    dateInput.min = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().split("T")[0];

    form.addEventListener("submit", async function (e) {
        e.preventDefault();
        if (!window.ClearBeautyAuth || !ClearBeautyAuth.isLoggedIn()) {
            ClearBeautyAuth.requireAuth("master_profile.html");
            return;
        }

        const booking = {
            serviceId: parseInt(document.getElementById("booking-service").value),
            clientName: document.getElementById("booking-name").value,
            clientPhone: document.getElementById("booking-phone").value,
            bookingDate: document.getElementById("booking-date").value + "T" + document.getElementById("booking-time").value + ":00"
        };

        if (master.isLocalMaster || String(master.id).startsWith("local-")) {
            try {
                if (!window.ClearBeautyMasterData) throw new Error("Нет модуля записей");
                const saved = ClearBeautyMasterData.addBooking(master.id, {
                    ...booking,
                    serviceName: (master.services || []).find(s => String(s.id) === String(booking.serviceId))?.name
                });
                alert(`Заявка отправлена мастеру!\nНомер: ${saved.id}`);
                this.reset();
            } catch (err) {
                alert("Ошибка: " + (err.message || "не удалось отправить заявку"));
            }
            return;
        }

        try {
            const res = await fetch("/api/bookings", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(booking)
            });
            if (!res.ok) throw new Error("Ошибка");
            const saved = await res.json();
            alert(`Запись №${saved.id} создана!`);
            this.reset();
        } catch (err) {
            alert("Ошибка: " + err.message);
        }
    });
}
