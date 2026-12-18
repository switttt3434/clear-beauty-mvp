function escapeHtmlBooking(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

async function buildServiceLookup() {
    const map = new Map();

    const addMasters = (masters) => {
        if (!Array.isArray(masters)) return;
        for (const m of masters) {
            const masterName = m.name ?? m.Name ?? "Мастер";
            const salonName = m.salon ?? m.Salon ?? m.district ?? m.District ?? "";
            const services = m.services ?? m.Services ?? [];
            for (const s of services) {
                const sid = Number(s.id ?? s.Id);
                if (!Number.isNaN(sid)) {
                    map.set(sid, {
                        serviceName: s.name ?? s.Name ?? s.title ?? s.Title ?? "Услуга",
                        masterName,
                        salonName
                    });
                }
            }
        }
    };

    if (window.ClearBeautyMasters?.getAll) {
        addMasters(window.ClearBeautyMasters.getAll());
    } else if (Array.isArray(window.mastersData)) {
        addMasters(window.mastersData);
    }

    if (map.size === 0) {
        try {
            const res = await fetch("/api/masters");
            if (res.ok) addMasters(await res.json());
        } catch (_) {}
    }

    return map;
}

document.addEventListener("DOMContentLoaded", async function () {
    const container = document.getElementById("nearest-booking-container");
    if (!container) return;

    const user = window.ClearBeautyAuth ? ClearBeautyAuth.getCurrentUser() : null;
    if (!user) {
        container.innerHTML = '<p style="color:#888;text-align:center;padding:20px;">Войдите, чтобы увидеть свои записи</p>';
        return;
    }

    const numericUserId = Number(user.id);
    if (!Number.isInteger(numericUserId) || numericUserId <= 0) {
        container.innerHTML = '<p style="color:#888;text-align:center;padding:20px;">Для этого аккаунта записи из БД не загружаются</p>';
        return;
    }

    try {
        const [response, lookup] = await Promise.all([
            fetch(`/api/bookings/user/${numericUserId}`),
            buildServiceLookup()
        ]);

        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const payload = await response.json();
        const bookings = Array.isArray(payload) ? payload : [];

        if (!bookings.length) {
            container.innerHTML = '<p style="color:#888;text-align:center;padding:20px;">У вас пока нет записей. <a href="index.html" style="color:#71569f;">Выбрать мастера →</a></p>';
            return;
        }

        const activeBookings = bookings.filter(b => String(b.status ?? b.Status ?? "").toLowerCase() !== "cancelled");
        const pool = activeBookings.length ? activeBookings : bookings;

        const sorted = pool
            .slice()
            .sort((a, b) => new Date(a.bookingDate ?? a.BookingDate) - new Date(b.bookingDate ?? b.BookingDate));

        const now = Date.now() - 60 * 60 * 1000;
        const upcoming = sorted.find(b => {
            const ts = new Date(b.bookingDate ?? b.BookingDate).getTime();
            return !Number.isNaN(ts) && ts >= now;
        }) || sorted[0];

        const rawDate = upcoming.bookingDate ?? upcoming.BookingDate;
        const date = new Date(rawDate);
        const hasValidDate = !Number.isNaN(date.getTime());

        const monthShort = hasValidDate
            ? date.toLocaleDateString("ru-RU", { month: "short" }).toUpperCase().replace(".", "")
            : "—";
        const dayNum = hasValidDate ? date.getDate() : "—";
        const dateStr = hasValidDate
            ? date.toLocaleDateString("ru-RU", { day: "numeric", month: "long" })
            : String(rawDate || "");
        const timeStr = hasValidDate
            ? date.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })
            : "";

        const serviceId = Number(upcoming.serviceId ?? upcoming.ServiceId);
        const info = lookup.get(serviceId) || {};

        const service = upcoming.service ?? upcoming.Service ?? {};
        const master = service.master ?? service.Master ?? {};

        const serviceName = info.serviceName || service.name || service.Name || `Услуга #${serviceId || "?"}`;
        const masterName = info.masterName || master.name || master.Name || "Мастер";
        const salonName = info.salonName || master.salon || master.district || "";
        const clientPhone = upcoming.clientPhone ?? upcoming.ClientPhone ?? "не указан";
        const bookingId = upcoming.id ?? upcoming.Id ?? "";
        const status = String(upcoming.status ?? upcoming.Status ?? "").toLowerCase();

        const statusText = status === "cancelled"
            ? "Отменена"
            : "Запись подтверждена";

        const statusClass = status === "cancelled"
            ? "appointment-status appointment-status--cancelled"
            : "appointment-status appointment-status--confirmed";
     
        container.innerHTML = `
            <div class="appointment-card">
                <div class="appointment-date">
                    <span>${escapeHtmlBooking(monthShort)}</span>
                    <strong>${escapeHtmlBooking(dayNum)}</strong>
                </div>
                <div class="appointment-info">
                    <h4>${escapeHtmlBooking(serviceName)}</h4>
                    <p>${escapeHtmlBooking(masterName)}${salonName ? " · " + escapeHtmlBooking(salonName) : ""}</p>
                    <p>${escapeHtmlBooking(dateStr)}${timeStr ? " · " + escapeHtmlBooking(timeStr) : ""}</p>
                   <span class="${statusClass}">${escapeHtmlBooking(statusText)}</span>
                </div>
                <button type="button" class="appointment-more">Подробнее</button>
            </div>
        `;

        const detailsBtn = container.querySelector(".appointment-more");
        if (detailsBtn) {
            detailsBtn.addEventListener("click", function () {
                alert(
                    `Запись №${bookingId}\n` +
                    `Услуга: ${serviceName}\n` +
                    `Мастер: ${masterName}\n` +
                    `Телефон: ${clientPhone}`
                );
            });
        }
    } catch (err) {
        console.error("Ошибка загрузки ближайшей записи:", err);
        container.innerHTML = '<p style="color:#c0392b;text-align:center;padding:20px;">Не удалось загрузить записи</p>';
    }
});
