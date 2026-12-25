// Локальные фото вместо внешних ссылок
window.ClearBeautyImages = {
    // Индивидуальные фото по id / имени
    overrides: {
        25: "images/masters/aigul-slovo.png?v=4",
        "айгуль": "images/masters/aigul-slovo.png?v=4"
    },

    masterPhoto: function (id, name) {
        const byId = this.overrides[Number(id)];
        if (byId) return byId;
        const byName = this.overrides[String(name || "").trim().toLowerCase()];
        if (byName) return byName;

        const n = ((Math.abs(Number(id) || 1) - 1) % 8) + 1;
        return "images/masters/master-" + String(n).padStart(2, "0") + ".jpg";
    },

    resolveMasterPhoto: function (master) {
        const external = master && (master.imageUrl || master.ImageUrl || "");
        if (external && !/^https?:\/\//i.test(external) && !String(external).includes("master-0")) return external;
        return this.masterPhoto(master && (master.id || master.Id), master && (master.name || master.Name));
    },

    portfolioFor: function (specialization, id) {
        const spec = String(specialization || "").toLowerCase();
        const pool = [
            "images/offers/manicure.jpg",
            "images/offers/haircut.jpg",
            "images/offers/brows.jpg",
            "images/offers/face-care.jpg",
            "images/offers/lashes.jpg",
            "images/offers/massage.jpg"
        ];

        let preferred = pool.slice();
        if (spec.includes("маник") || spec.includes("педик")) preferred = ["images/offers/manicure.jpg", "images/offers/lashes.jpg", "images/offers/brows.jpg"];
        else if (spec.includes("стриж") || spec.includes("волос") || spec.includes("парик") || spec.includes("окраш")) preferred = ["images/offers/haircut.jpg", "images/offers/brows.jpg", "images/offers/face-care.jpg"];
        else if (spec.includes("бров")) preferred = ["images/offers/brows.jpg", "images/offers/lashes.jpg", "images/offers/face-care.jpg"];
        else if (spec.includes("ресниц") || spec.includes("lash")) preferred = ["images/offers/lashes.jpg", "images/offers/brows.jpg", "images/offers/manicure.jpg"];
        else if (spec.includes("космет") || spec.includes("лиц")) preferred = ["images/offers/face-care.jpg", "images/offers/massage.jpg", "images/offers/brows.jpg"];
        else if (spec.includes("массаж")) preferred = ["images/offers/massage.jpg", "images/offers/face-care.jpg", "images/offers/haircut.jpg"];
        else if (spec.includes("макияж") || spec.includes("визаж")) preferred = ["images/offers/lashes.jpg", "images/offers/face-care.jpg", "images/offers/brows.jpg"];

        // Номер мастера задаёт порядок фото, поэтому при обновлении страницы он сохраняется.
        const shift = Math.abs(Number(id) || 0) % preferred.length;
        return [
            preferred[shift % preferred.length],
            preferred[(shift + 1) % preferred.length],
            preferred[(shift + 2) % preferred.length]
        ];
    }
};
