document.addEventListener("DOMContentLoaded", async function () {
    const container = document.querySelector(".favorites-grid");
    const emptyMessage = document.querySelector(".favorites-empty");
    if (!container || !emptyMessage) return;

    function message(title, text, login = false) {
        container.hidden = true;
        container.replaceChildren();
        emptyMessage.hidden = false;
        emptyMessage.replaceChildren();
        const icon = document.createElement("div");
        icon.className = "favorites-empty-icon";
        icon.textContent = "♡";
        const heading = document.createElement("h2");
        heading.textContent = title;
        const description = document.createElement("p");
        description.textContent = text;
        emptyMessage.append(icon, heading, description);
        if (login) {
            const link = document.createElement("a");
            link.href = ClearBeautyFavorites.loginUrl();
            link.className = "back-to-catalog";
            link.textContent = "Войти в аккаунт";
            emptyMessage.appendChild(link);
        }
    }

    let loading = false;
    async function load() {
        if (loading) return;
        loading = true;
        try {
            if (!ClearBeautyFavorites.accountId()) {
                message("Ваше избранное", "Войдите в аккаунт, чтобы увидеть сохранённых мастеров.", true);
                return;
            }
            const masters = await ClearBeautyFavorites.loadMasters();
            if (!masters.length) {
                message("Пока здесь пусто", "Добавляйте любимых мастеров в избранное, чтобы они всегда были под рукой.");
                return;
            }
            emptyMessage.hidden = true;
            container.hidden = false;
            container.replaceChildren();
            for (const master of masters) container.appendChild(ClearBeautyCards.create(master, true));
        } catch (error) {
            if (error.authRequired) message("Войдите в аккаунт", "Чтобы увидеть своё избранное, подтвердите вход.", true);
            else message("Не удалось загрузить избранное", error.message);
        } finally {
            loading = false;
        }
    }

    // Один обработчик на всю сетку работает и после замены карточек.
    container.addEventListener("click", async function (event) {
        const heart = event.target.closest(".favorite");
        if (heart) {
            event.preventDefault();
            event.stopPropagation();
            if (heart.disabled) return;
            heart.disabled = true;
            try {
                await ClearBeautyFavorites.remove(heart.dataset.favorite);
                heart.closest(".master-card").remove();
                if (!container.querySelector(".master-card"))
                    message("Пока здесь пусто", "Добавляйте любимых мастеров в избранное, чтобы они всегда были под рукой.");
            } catch (error) {
                ClearBeautyFavorites.handleError(error);
                heart.disabled = false;
            }
            return;
        }
        const card = event.target.closest(".master-card");
        if (card) ClearBeautyCards.openMaster(card.dataset.masterId);
    });

    await load();
    // После возврата на вкладку учитываем изменения, сделанные на других страницах.
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") load();
    });
    window.addEventListener("pageshow", event => { if (event.persisted) load(); });
});
