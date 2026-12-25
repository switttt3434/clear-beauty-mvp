window.ClearBeautyCards = (function () {
    // Цены берём исключительно из реальных услуг, без демонстрационных сумм.
    function minPrice(master) {
        const services = Array.isArray(master.services) ? master.services : (master.Services || []);
        const prices = services.map(s => Number(s.price ?? s.Price)).filter(p => Number.isFinite(p) && p > 0);
        return prices.length ? Math.min(...prices) : null;
    }

    function priceText(master) {
        const price = minPrice(master);
        return price == null ? "Цена не указана" : "от " + price.toLocaleString("ru-RU") + " ₽";
    }

    function ratingText(master) {
        const count = Number(master.reviewsCount || 0);
        const rating = Number(master.rating);
        if (master.rating == null || !Number.isFinite(rating) || count <= 0) return "Нет оценок";
        return "★ " + rating.toFixed(1) + " (" + count + ")";
    }

    function photo(master) {
        return master.imageUrl || (window.ClearBeautyImages
            ? ClearBeautyImages.resolveMasterPhoto(master)
            : "images/masters/master-01.jpg");
    }

    function setHeart(button, selected) {
        button.textContent = selected ? "♥" : "♡";
        button.classList.toggle("active", selected);
        button.setAttribute("aria-pressed", String(selected));
        button.setAttribute("aria-label", selected ? "Удалить из избранного" : "Добавить в избранное");
        button.title = selected ? "Удалить из избранного" : "Добавить в избранное";
    }

    // Один и тот же шаблон для главной страницы и страницы избранного.
    function create(master, selected) {
        const card = document.createElement("div");
        card.className = "master-card";
        card.dataset.masterId = String(master.id ?? master.Id);
        card.innerHTML = `
            <div class="master-photo">
                <img alt="">
                <span class="online-badge" hidden>Онлайн-запись</span>
            </div>
            <div class="master-info">
                <button class="favorite" type="button"></button>
                <h3></h3>
                <p class="master-specialty"></p>
                <div class="master-rating"></div>
                <div class="master-price"></div>
                <div class="master-location"></div>
                <button class="details-button" type="button">Подробнее</button>
            </div>`;

        const name = master.name ?? master.Name ?? "Без имени";
        const img = card.querySelector("img");
        img.alt = name;
        img.addEventListener("error", () => { img.src = "images/masters/master-01.jpg"; }, { once: true });
        img.src = photo(master);
        const badge = card.querySelector(".online-badge");
        badge.hidden = master.onlineBooking === false;
        const button = card.querySelector(".favorite");
        button.dataset.favorite = card.dataset.masterId;
        setHeart(button, selected);
        card.querySelector("h3").textContent = name;
        card.querySelector(".master-specialty").textContent = master.specialization ?? master.Specialization ?? "Бьюти-мастер";
        const rating = card.querySelector(".master-rating");
        rating.textContent = ratingText(master);
        rating.classList.toggle("rating-empty", Number(master.reviewsCount || 0) === 0);
        const price = card.querySelector(".master-price");
        price.textContent = priceText(master);
        price.classList.toggle("price-empty", minPrice(master) == null);
        const address = master.salon || master.address || master.Address || master.district || master.District || "";
        const distance = master.distance == null || !Number.isFinite(Number(master.distance)) ? "" : Number(master.distance).toFixed(1) + " км";
        const location = card.querySelector(".master-location");
        location.textContent = [distance, address].filter(Boolean).join(" · ");
        location.hidden = !location.textContent;
        return card;
    }

    function openMaster(id) {
        // Сохраняем выбранного мастера перед переходом на страницу профиля.
        localStorage.setItem("selectedMasterId", String(id));
        location.href = "master_profile.html?id=" + encodeURIComponent(id);
    }

    return { minPrice, priceText, ratingText, photo, setHeart, create, openMaster };
})();
