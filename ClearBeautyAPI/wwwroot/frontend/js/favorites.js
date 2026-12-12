document.addEventListener("DOMContentLoaded", async function () {
    const container = document.querySelector(".favorites-grid");
    const emptyMessage = document.querySelector(".favorites-empty");
    if (!container) return;

    const STORAGE_KEY = "clearBeautyFavorites";
    let favIds = [];
    
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
        favIds = raw.map(item => String(typeof item === "object" ? item.id : item));
    } catch {
        favIds = [];
    }

    if (favIds.length === 0) {
        container.hidden = true;
        if (emptyMessage) emptyMessage.hidden = false;
        return;
    }

    let allMasters = [];
    try {
        const response = await fetch("/api/masters");
        if (!response.ok) throw new Error("Ошибка сервера");
        allMasters = await response.json();
    } catch (err) {
        container.innerHTML = '<p style="padding:20px;color:red;">Не удалось загрузить данные.</p>';
        return;
    }

    const favorites = allMasters.filter(m => favIds.includes(String(m.id)));

    if (favorites.length === 0) {
        container.hidden = true;
        if (emptyMessage) emptyMessage.hidden = false;
        return;
    }

    container.hidden = false;
    if (emptyMessage) emptyMessage.hidden = true;

    container.innerHTML = "";
    favorites.forEach(master => {
        const card = document.createElement("div");
        card.className = "master-card";
        card.dataset.masterId = master.id;

        const name = master.name || "Без имени";
        const spec = master.specialization || "Бьюти-мастер";
        const rating = (master.rating == null || isNaN(master.rating)) ? "—" : Number(master.rating).toFixed(1);
        const reviews = (master.reviewsCount == null) ? 0 : master.reviewsCount;
        const distance = (master.distance == null || isNaN(master.distance)) ? "—" : Number(master.distance).toFixed(1);
        const salon = master.salon || "";
        const online = master.onlineBooking ? '<span class="online-badge">Онлайн-запись</span>' : "";

        const imageUrl = (window.ClearBeautyImages
            ? ClearBeautyImages.resolveMasterPhoto(master)
            : (master.imageUrl || "images/masters/master-01.jpg"));

        card.innerHTML = `
            <div class="master-photo">
                <img src="${imageUrl}" alt="${name}" onerror="this.src='images/masters/master-01.jpg'">
                ${online}
            </div>
            <div class="master-info">
                <button class="favorite active" type="button" data-favorite="${master.id}" aria-pressed="true">♥</button>
                <h3>${name}</h3>
                <p class="master-specialty">${spec}</p>
                <div class="master-rating">★ ${rating} <span>(${reviews})</span></div>
                <div class="master-location">⌖ ${distance} км${salon ? " · " + salon : ""}</div>
                <button class="details-button">Подробнее</button>
            </div>
        `;
        container.appendChild(card);
    });

    container.addEventListener("click", function (event) {
        const heart = event.target.closest(".favorite");
        if (heart) {
            event.preventDefault();
            event.stopPropagation();
            const id = String(heart.dataset.favorite);
            const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
            const updated = raw
                .map(item => String(typeof item === "object" ? item.id : item))
                .filter(x => x !== id);
            localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
            location.reload();
            return;
        }

        const card = event.target.closest(".master-card");
        if (card) {
            localStorage.setItem("selectedMasterId", card.dataset.masterId);
            window.location.href = "master_profile.html";
        }
    });
});