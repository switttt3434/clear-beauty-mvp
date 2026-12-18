function escapeHtmlBookingsPage(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

async function buildBookingsLookup() {
    const map = new Map();

    const addMasters = (masters) => {
        if (!Array.isArray(masters)) return;
        for (const m of masters) {
            const masterId = m.id ?? m.Id ?? null;
            const masterName = m.name ?? m.Name ?? "Мастер";
            const salonName = m.salon ?? m.Salon ?? m.district ?? m.District ?? "";
            const services = m.services ?? m.Services ?? [];
            for (const s of services) {
                const sid = Number(s.id ?? s.Id);
                if (!Number.isNaN(sid)) {
                    map.set(sid, {
                        serviceName: s.name ?? s.Name ?? s.title ?? s.Title ?? "Услуга",
                        price: s.price ?? s.Price ?? null,
                        masterId,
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
        } catch (_) { }
    }

    return map;
}

function getStatusMeta(statusRaw) {
    const s = String(statusRaw ?? "").toLowerCase();
    if (s === "cancelled") return { key: "cancelled", text: "Отменена" };
    if (s === "completed") return { key: "completed", text: "Завершена" };
    if (s === "confirmed") return { key: "confirmed", text: "Запись подтверждена" };
    return { key: "new", text: "Запись подтверждена" };
}

function canLeaveReview(booking) {
    const status = String(booking.status ?? booking.Status ?? "").toLowerCase();
    if (status === "cancelled") return false;
    if (status === "completed") return true;

    const rawDate = booking.bookingDate ?? booking.BookingDate ?? booking.date;
    const ts = new Date(rawDate).getTime();
    if (Number.isNaN(ts)) return false;

    // Разрешаем отзыв только после прошедшего визита (через 1 час после начала)
    return ts + 60 * 60 * 1000 <= Date.now();
}

function formatBookingTime(booking, date, valid) {
    const explicitTime = booking.time ?? booking.Time ?? booking.slotTime ?? booking.SlotTime;
    if (explicitTime) return String(explicitTime).slice(0, 5);
    if (!valid) return "";
    return date.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
}

document.addEventListener("DOMContentLoaded", async function () {
    const guestBox = document.getElementById("bookings-guest");
    const contentBox = document.getElementById("bookings-content");
    const listEl = document.getElementById("bookings-list");
    const filtersEl = document.getElementById("bookings-filters");
    if (!guestBox || !contentBox || !listEl) return;

    const user = window.ClearBeautyAuth ? ClearBeautyAuth.getCurrentUser() : null;
    if (!user) {
        guestBox.hidden = false;
        contentBox.hidden = true;
        return;
    }

    const numericUserId = Number(user.id);
    if (!Number.isInteger(numericUserId) || numericUserId <= 0) {
        guestBox.hidden = false;
        contentBox.hidden = true;
        return;
    }

    guestBox.hidden = true;
    contentBox.hidden = false;

    let allBookings = [];
    let lookup = new Map();
    let activeFilter = "all";

    const render = () => {
        const now = Date.now() - 60 * 60 * 1000;
        const filtered = allBookings.filter((b) => {
            const statusKey = getStatusMeta(b.status ?? b.Status).key;
            const ts = new Date(b.bookingDate ?? b.BookingDate).getTime();
            if (activeFilter === "cancelled") return statusKey === "cancelled";
            if (activeFilter === "upcoming") {
                return statusKey !== "cancelled" && statusKey !== "completed" && (Number.isNaN(ts) || ts >= now);
            }
            return true;
        });

        if (!filtered.length) {
            listEl.innerHTML = '<p style="color:#888;padding:20px;grid-column:1/-1;">Записей в этой категории пока нет. <a href="index.html" style="color:#71569f;">Выбрать мастера →</a></p>';
            return;
        }

        listEl.innerHTML = filtered.map((b) => {
            const rawDate = b.bookingDate ?? b.BookingDate;
            const date = new Date(rawDate);
            const valid = !Number.isNaN(date.getTime());

            const monthShort = valid
                ? date.toLocaleDateString("ru-RU", { month: "short" }).toUpperCase().replace(".", "")
                : "—";
            const dayNum = valid ? date.getDate() : "—";
            const dateStr = valid ? date.toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) : String(rawDate || "");
            const timeStr = formatBookingTime(b, date, valid);

            const sid = Number(b.serviceId ?? b.ServiceId);
            const info = lookup.get(sid) || {};
            const serviceName = info.serviceName || `Услуга #${sid || "?"}`;
            const masterName = info.masterName || "Мастер";
            const salonName = info.salonName || "";
            const statusMeta = getStatusMeta(b.status ?? b.Status);
            const bookingId = b.id ?? b.Id ?? "";
            const priceText = info.price ? ` · ${info.price} ₽` : "";
            const reviewHref = info.masterId
                ? `master_profile.html?id=${encodeURIComponent(info.masterId)}#reviews`
                : "index.html";

            const reviewBtnHtml = canLeaveReview(b)
                ? `<a class="appointment-review-btn" href="${escapeHtmlBookingsPage(reviewHref)}">Оставить отзыв</a>`
                : "";

            const cancelBtnHtml = statusMeta.key !== "cancelled" && statusMeta.key !== "completed"
                ? `<button type="button" class="appointment-cancel" data-cancel="${escapeHtmlBookingsPage(bookingId)}" style="background:#fff0f3;color:#b42348;border:1px solid #f5c2cf;border-radius:8px;padding:6px 12px;cursor:pointer;">Отменить</button>`
                : "";

            return `
                <article class="appointment-card" data-booking-id="${escapeHtmlBookingsPage(bookingId)}">
                    <div class="appointment-date">
                        <span>${escapeHtmlBookingsPage(monthShort)}</span>
                        <strong>${escapeHtmlBookingsPage(dayNum)}</strong>
                    </div>
                    <div class="appointment-info">
                        <h4>${escapeHtmlBookingsPage(serviceName)}</h4>
                        <p>${escapeHtmlBookingsPage(masterName)}${salonName ? " · " + escapeHtmlBookingsPage(salonName) : ""}${escapeHtmlBookingsPage(priceText)}</p>
                        <p>${escapeHtmlBookingsPage(dateStr)}${timeStr ? " · " + escapeHtmlBookingsPage(timeStr) : ""}</p>
                        <span class="appointment-status">${escapeHtmlBookingsPage(statusMeta.text)}</span>
                        <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                            ${reviewBtnHtml}
                            <button type="button" class="appointment-more" data-details="${escapeHtmlBookingsPage(bookingId)}">Подробнее</button>
                            ${cancelBtnHtml}
                        </div>
                    </div>
                </article>
            `;
        }).join("");

        listEl.querySelectorAll(".appointment-more").forEach((btn) => {
            btn.addEventListener("click", () => {
                const id = btn.getAttribute("data-details");
                const item = allBookings.find((x) => String(x.id ?? x.Id) === String(id));
                if (!item) return;
                const sid = Number(item.serviceId ?? item.ServiceId);
                const info = lookup.get(sid) || {};
                alert(
                    `Запись №${item.id ?? item.Id}\n` +
                    `Услуга: ${info.serviceName || "Услуга"}\n` +
                    `Мастер: ${info.masterName || "Мастер"}\n` +
                    `Телефон: ${item.clientPhone ?? item.ClientPhone ?? "не указан"}`
                );
            });
        });

        listEl.querySelectorAll(".appointment-cancel").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const id = btn.getAttribute("data-cancel");
                if (!id) return;

                if (!confirm("Отменить эту запись?")) return;

                btn.disabled = true;
                try {
                    const res = await fetch(`/api/bookings/${encodeURIComponent(id)}/cancel`, {
                        method: "PATCH"
                    });
                    if (!res.ok) throw new Error(`HTTP ${res.status}`);

                    const target = allBookings.find((x) => String(x.id ?? x.Id) === String(id));
                    if (target) {
                        target.status = "cancelled";
                        target.Status = "cancelled";
                    }

                    render();
                } catch (err) {
                    console.error("Ошибка отмены записи:", err);
                    alert("Не удалось отменить запись");
                    btn.disabled = false;
                }
            });
        });
    };

    if (filtersEl) {
        filtersEl.querySelectorAll("button[data-filter]").forEach((btn) => {
            btn.addEventListener("click", () => {
                activeFilter = btn.getAttribute("data-filter") || "all";
                render();
            });
        });
    }

    try {
        const [res, builtLookup] = await Promise.all([
            fetch(`/api/bookings/user/${numericUserId}`),
            buildBookingsLookup()
        ]);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        lookup = builtLookup;
        const payload = await res.json();
        allBookings = (Array.isArray(payload) ? payload : [])
            .slice()
            .sort((a, b) => new Date(b.bookingDate ?? b.BookingDate) - new Date(a.bookingDate ?? a.BookingDate));

        render();
    } catch (err) {
        console.error("Ошибка загрузки записей:", err);
        listEl.innerHTML = '<p style="color:#c0392b;padding:20px;">Не удалось загрузить записи</p>';
    }
});