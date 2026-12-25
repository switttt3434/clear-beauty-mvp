document.addEventListener("DOMContentLoaded", async function () {
    const container = document.getElementById("favorites-preview");
    if (!container) return;

    function message(text, login = false) {
        container.replaceChildren();
        const p = document.createElement("p");
        p.className = "favorites-preview-message";
        p.textContent = text;
        if (login) {
            const link = document.createElement("a");
            link.href = ClearBeautyFavorites.loginUrl();
            link.textContent = " Войти";
            p.appendChild(link);
        }
        container.appendChild(p);
    }

    let loading = false;
    async function load() {
        if (loading) return;
        loading = true;
        try {
            if (!ClearBeautyFavorites.accountId()) {
                message("Войдите в аккаунт, чтобы сохранить мастеров.", true);
                return;
            }
            const favorites = await ClearBeautyFavorites.loadMasters();
            if (!favorites.length) {
                message("Вы ещё никого не добавили в избранное.");
                return;
            }
            container.replaceChildren();
            // В профиле показываем только две карточки из полного списка избранного.
            for (const master of favorites.slice(0, 2)) {
                const card = document.createElement("div");
                card.className = "favorite-master";
                card.dataset.masterId = String(master.id ?? master.Id);
                card.innerHTML = `
                    <img alt="">
                    <div><h4></h4><p class="preview-specialty"></p><p class="preview-rating"></p><p class="preview-price"></p></div>
                    <button class="favorite-heart active" type="button" aria-label="Удалить из избранного">♥</button>`;
                const name = master.name ?? master.Name ?? "Без имени";
                const img = card.querySelector("img");
                img.alt = name;
                img.addEventListener("error", () => { img.src = "images/masters/master-01.jpg"; }, { once: true });
                img.src = ClearBeautyCards.photo(master);
                card.querySelector("h4").textContent = name;
                card.querySelector(".preview-specialty").textContent = master.specialization ?? master.Specialization ?? "Бьюти-мастер";
                card.querySelector(".preview-rating").textContent = ClearBeautyCards.ratingText(master);
                card.querySelector(".preview-price").textContent = ClearBeautyCards.priceText(master);
                card.querySelector("button").dataset.favorite = card.dataset.masterId;
                container.appendChild(card);
            }
        } catch (error) {
            message(error.authRequired ? "Подтвердите вход, чтобы увидеть избранное." : error.message, error.authRequired);
        } finally {
            loading = false;
        }
    }

    // По месту клика определяем, какую карточку открыть или убрать из избранного.
    container.addEventListener("click", async function (event) {
        const heart = event.target.closest(".favorite-heart");
        if (heart) {
            event.preventDefault();
            event.stopPropagation();
            if (heart.disabled) return;
            heart.disabled = true;
            try {
                await ClearBeautyFavorites.remove(heart.dataset.favorite);
                await load();
            } catch (error) {
                ClearBeautyFavorites.handleError(error);
                heart.disabled = false;
            }
            return;
        }
        const card = event.target.closest(".favorite-master");
        if (card) ClearBeautyCards.openMaster(card.dataset.masterId);
    });

    await load();
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") load();
    });
    window.addEventListener("pageshow", event => { if (event.persisted) load(); });
});
