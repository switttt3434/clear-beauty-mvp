document.addEventListener("DOMContentLoaded", async function () {
    const container = document.getElementById("nearest-booking-container");
    if (!container) return;

    // Получаем текущего пользователя через ClearBeautyAuth
    const user = window.ClearBeautyAuth ? ClearBeautyAuth.getCurrentUser() : null;
    if (!user) {
        container.innerHTML = '<p style="color:#888;text-align:center;padding:20px;">Войдите, чтобы увидеть свои записи</p>';
        return;
    }

    try {
        const response = await fetch(`/api/bookings/user/${user.id}`);
        if (!response.ok) throw new Error("Ошибка загрузки");

        const bookings = await response.json();

        if (!bookings.length) {
            container.innerHTML = '<p style="color:#888;text-align:center;padding:20px;">У вас пока нет записей. <a href="index.html" style="color:#71569f;">Выбрать мастера →</a></p>';
            return;
        }

        // Берём ближайшую будущую запись
        const now = new Date();
        const upcoming = bookings.find(b => new Date(b.bookingDate) >= now) || bookings[0];

        const date = new Date(upcoming.bookingDate);
        const monthShort = date.toLocaleDateString("ru-RU", { month: "short" }).toUpperCase().replace(".", "");
        const dayNum = date.getDate();
        const dateStr = date.toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
        const timeStr = date.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });

        const serviceName = upcoming.service?.name || "Услуга";
        const masterName = upcoming.service?.master?.name || "Мастер";
        const salonName = upcoming.service?.master?.salon || upcoming.service?.master?.district || "";

        const statusText = upcoming.status === "confirmed" ? "Запись подтверждена"
                         : upcoming.status === "cancelled" ? "Отменена"
                         : "Ожидает подтверждения";

        container.innerHTML = `
            <div class="appointment-card">
                <div class="appointment-date">
                    <span>${monthShort}</span>
                    <strong>${dayNum}</strong>
                </div>
                <div class="appointment-info">
                    <h4>${serviceName}</h4>
                    <p>${masterName}${salonName ? " · " + salonName : ""}</p>
                    <p>${dateStr} · ${timeStr}</p>
                    <span class="appointment-status">${statusText}</span>
                </div>
                <button class="appointment-more" onclick="alert('Запись №${upcoming.id}\\nУслуга: ${serviceName}\\nМастер: ${masterName}\\nТелефон: ${upcoming.clientPhone}')">
                    Подробнее
                </button>
            </div>
        `;
    } catch (err) {
        console.error(err);
        container.innerHTML = '<p style="color:#c0392b;text-align:center;padding:20px;">Не удалось загрузить записи</p>';
    }
});