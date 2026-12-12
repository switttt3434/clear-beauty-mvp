document.addEventListener("DOMContentLoaded", async function () {
    const container = document.getElementById("favorites-preview");
    if (!container) return;

    const STORAGE_KEY = "clearBeautyFavorites";

    // Загружаем всех мастеров из БД
    let allMasters = [];
    try {
        const response = await fetch("/api/masters");
        if (!response.ok) throw new Error("Ошибка сервера");
        allMasters = await response.json();
    } catch (err) {
        console.error("Не удалось загрузить мастеров:", err);
        container.innerHTML = '<p style="padding:20px;color:red;">Не удалось загрузить данные.</p>';
        return;
    }

    // Читаем избранное из localStorage (ТОЧНО КАК В favorites.js)
    let favIds = [];
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
        favIds = raw.map(item => String(typeof item === "object" ? item.id : item));
    } catch {
        favIds = [];
    }

    // Фильтруем избранных мастеров
    const favorites = allMasters.filter(m => favIds.includes(String(m.id)));

    // Показываем "пусто" если ничего нет
    if (favorites.length === 0) {
        container.innerHTML = '<p style="color:#a38bc9; text-align:center; padding:20px;">Вы ещё никого не добавили в избранное</p>';
        return;
    }

    // Рендерим первые 2 карточки (превью)
    container.innerHTML = "";
    favorites.slice(0, 2).forEach(master => {
        const card = document.createElement("div");
        card.className = "favorite-master";
        card.dataset.masterId = master.id;

        const name = master.name || "Без имени";
        const spec = master.specialization || "Бьюти-мастер";
        const initials = name.split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase();
        const fallbackSvg = `data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect fill='%23eee8f5' width='100' height='100'/><text x='50' y='58' font-size='38' text-anchor='middle' fill='%23876bb0' font-family='Arial'>${initials}</text></svg>`;
        const imageUrl = master.imageUrl || "";

        card.innerHTML = `
            <img src="${imageUrl || fallbackSvg}" alt="${name}" onerror="this.src='${fallbackSvg}'">
            <div>
                <h4>${name}</h4>
                <p>${spec}</p>
            </div>
            <button class="favorite-heart" type="button" data-favorite="${master.id}">♥</button>
        `;

        container.appendChild(card);
    });

    // Обработчик клика по сердечку (ТОЧНО КАК В favorites.js)
    container.addEventListener("click", function (event) {
        const heart = event.target.closest(".favorite-heart");
        if (heart) {
            event.preventDefault();
            event.stopPropagation();
            
            const id = String(heart.dataset.favorite);
            
            // Удаляем из localStorage
            const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
            const updated = raw
                .map(item => String(typeof item === "object" ? item.id : item))
                .filter(x => x !== id);
            localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
            
            // Перезагружаем блок
            location.reload();
            return;
        }
    });

    // Перезагрузка при возврате на вкладку (если на странице избранного что-то меняли)
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") {
            location.reload();
        }
    });
});