// Используем единые правила для карточек каталога и избранного
window.ClearBeautyCards = (function () {
    // Цены берём исключительно из реальных услуг, без демонстрационных сумм.
    function minPrice(master) {
        // Учитываем оба написания поля услуг в ответах сервера
        const services = Array.isArray(master.services) ? master.services : (master.Services || []);
        // Переводим цены в числа и отбрасываем нулевые и ошибочные значения
        const prices = services.map(s => Number(s.price ?? s.Price)).filter(p => Number.isFinite(p) && p > 0);
        // При отсутствии подходящих цен возвращаем null
        return prices.length ? Math.min(...prices) : null;
    }

    // Готовим подпись стоимости
    function priceText(master) {
        // Берём самую дешёвую услугу
        const price = minPrice(master);
        // Пишем «от» перед суммой в рублях или поясняем отсутствие цены
        return price == null ? "Цена не указана" : "от " + price.toLocaleString("ru-RU") + " ₽";
    }

    // Собираем оценку и число отзывов для карточки
    function ratingText(master) {
        // По умолчанию считаем, что отзывов нет
        const count = Number(master.reviewsCount || 0);
        // Приводим средний балл к числу
        const rating = Number(master.rating);
        // Не показываем звёзды при отсутствии оценок
        if (master.rating == null || !Number.isFinite(rating) || count <= 0) return "Нет оценок";
        // Оставляем одну цифру после запятой и рядом указываем число отзывов
        return "★ " + rating.toFixed(1) + " (" + count + ")";
    }

    // Подбираем фото для карточки
    function photo(master) {
        // Сначала пробуем готовую ссылку из анкеты
        return master.imageUrl || (window.ClearBeautyImages
            // При наличии модуля фотографий просим его выбрать замену
            ? ClearBeautyImages.resolveMasterPhoto(master)
            // Без модуля ставим стандартный портрет
            : "images/masters/master-01.jpg");
    }

    // Обновляем вид и доступное описание кнопки избранного
    function setHeart(button, selected) {
        // Закрашиваем сердце для сохранённого мастера
        button.textContent = selected ? "♥" : "♡";
        // Переключаем выделение кнопки
        button.classList.toggle("active", selected);
        // Сообщаем программе экранного доступа о состоянии кнопки
        button.setAttribute("aria-pressed", String(selected));
        // Описываем действие при следующем нажатии
        button.setAttribute("aria-label", selected ? "Удалить из избранного" : "Добавить в избранное");
        // Дублируем действие в подсказке при наведении
        button.title = selected ? "Удалить из избранного" : "Добавить в избранное";
    }

    // Один и тот же шаблон для главной страницы и страницы избранного.
    function create(master, selected) {
        // Создаём отдельный блок мастера
        const card = document.createElement("div");
        // Подключаем стили каталога
        card.className = "master-card";
        // Запоминаем номер на карточке для обработки кликов
        card.dataset.masterId = String(master.id ?? master.Id);
        // Размечаем фото и поля услуг, рейтинга, цены и адреса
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

        // Если имя отсутствует, подставляем нейтральную подпись
        const name = master.name ?? master.Name ?? "Без имени";
        // Получаем изображение внутри созданной карточки
        const img = card.querySelector("img");
        // Используем имя как альтернативный текст
        img.alt = name;
        // При сбое загрузки один раз пробуем стандартное фото
        img.addEventListener("error", () => { img.src = "images/masters/master-01.jpg"; }, { once: true });
        // Начинаем загрузку после подключения обработчика ошибки
        img.src = photo(master);
        // Ищем отметку онлайн-записи
        const badge = card.querySelector(".online-badge");
        // Убираем отметку при явно отключённой онлайн-записи
        badge.hidden = master.onlineBooking === false;
        // Находим сердце для изменения избранного
        const button = card.querySelector(".favorite");
        // Связываем сердечко с номером мастера
        button.dataset.favorite = card.dataset.masterId;
        // Показываем, добавлен ли мастер в избранное
        setHeart(button, selected);
        // Заполняем заголовок именем мастера
        card.querySelector("h3").textContent = name;
        // Выводим специальность или общую подпись
        card.querySelector(".master-specialty").textContent = master.specialization ?? master.Specialization ?? "Бьюти-мастер";
        // Находим строку для оценки
        const rating = card.querySelector(".master-rating");
        // Подставляем подпись оценки
        rating.textContent = ratingText(master);
        // Выделяем карточки без отзывов отдельным стилем
        rating.classList.toggle("rating-empty", Number(master.reviewsCount || 0) === 0);
        // Выбираем место для стоимости
        const price = card.querySelector(".master-price");
        // Выводим цену самой доступной услуги
        price.textContent = priceText(master);
        // Меняем оформление, когда цены нет
        price.classList.toggle("price-empty", minPrice(master) == null);
        // Предпочитаем название салона, затем адрес и район
        const address = master.salon || master.address || master.Address || master.district || master.District || "";
        // Показываем расстояние с точностью до десятых километра, если оно известно
        const distance = master.distance == null || !Number.isFinite(Number(master.distance)) ? "" : Number(master.distance).toFixed(1) + " км";
        // Находим подпись под ценой
        const location = card.querySelector(".master-location");
        // Разделяем заполненные части адресной строки точкой
        location.textContent = [distance, address].filter(Boolean).join(" · ");
        // Скрываем всю строку, когда показывать нечего
        location.hidden = !location.textContent;
        // Передаём готовую карточку странице
        return card;
    }

    // Переходим из списка к конкретной анкете
    function openMaster(id) {
        // Сохраняем выбранного мастера перед переходом на страницу профиля.
        localStorage.setItem("selectedMasterId", String(id));
        // Передаём номер мастера в адресе страницы
        location.href = "master_profile.html?id=" + encodeURIComponent(id);
    }

    // Предоставляем страницам функции сборки и открытия карточек
    return { minPrice, priceText, ratingText, photo, setHeart, create, openMaster };
})();
