
// Дожидаемся появления сетки акций
document.addEventListener("DOMContentLoaded", function () {

    // Находим место для списка акций
    const offersGrid = document.getElementById("offers-grid");
    // Читаем варианты сортировки из формы
    const sortSelect = document.getElementById("offers-sort");

    // Пропускаем страницы без предложений
    if (!offersGrid) return;

    // Демонстрационные предложения
    const offers = [
        {
            // Номер записи
            id: 1,
            // Заголовок предложения
            title: "Маникюр с покрытием гель-лак",
            // Группа услуг каталога
            category: "Маникюр",
            // Путь к обложке акции
            image: "images/offers/manicure.jpg",
            // Стоимость до применения скидки
            oldPrice: 2500,
            // Итоговая цена предложения
            newPrice: 1750,
            // Кто оказывает услугу
            provider: "Мастер Анна Петрова",
            // Где действует акция
            location: "Москва, ул. Тверская, 12",
            // Размер скидки в процентах
            discount: 30,
            // Ограничения предложения
            conditions: "Скидка для новых клиентов. В услугу входит маникюр и покрытие. Предварительная запись обязательна.",
            // Вес при сортировке по популярности
            popular: 10
        },
        {
            // Номер записи
            id: 2,
            // Заголовок предложения
            title: "Стрижка и укладка",
            // Группа услуг каталога
            category: "Волосы",
            // Путь к обложке акции
            image: "images/offers/haircut.jpg",
            // Стоимость до применения скидки
            oldPrice: 4000,
            // Итоговая цена предложения
            newPrice: 2800,
            // Кто оказывает услугу
            provider: "Beauty Studio",
            // Где действует акция
            location: "Москва, ул. Арбат, 25",
            // Размер скидки в процентах
            discount: 30,
            // Ограничения предложения
            conditions: "Предложение действует в будние дни. В стоимость входит стрижка и укладка.",
            // Вес при сортировке по популярности
            popular: 9
        },
        {
            // Номер записи
            id: 3,
            // Заголовок предложения
            title: "Комплекс коррекции и окрашивания бровей",
            // Группа услуг каталога
            category: "Брови",
            // Путь к обложке акции
            image: "images/offers/brows.jpg",
            // Стоимость до применения скидки
            oldPrice: 1800,
            // Итоговая цена предложения
            newPrice: 1200,
            // Кто оказывает услугу
            provider: "Мастер Екатерина",
            // Где действует акция
            location: "Москва, ул. Большая Дмитровка, 8",
            // Размер скидки в процентах
            discount: 33,
            // Ограничения предложения
            conditions: "Скидка при первом посещении. Запись осуществляется заранее.",
            // Вес при сортировке по популярности
            popular: 8
        },
        {
            // Номер записи
            id: 4,
            // Заголовок предложения
            title: "Уход за лицом",
            // Группа услуг каталога
            category: "Косметология",
            // Путь к обложке акции
            image: "images/offers/face-care.jpg",
            // Стоимость до применения скидки
            oldPrice: 5000,
            // Итоговая цена предложения
            newPrice: 3500,
            // Кто оказывает услугу
            provider: "Luna Beauty",
            // Где действует акция
            location: "Москва, ул. Садовая, 19",
            // Размер скидки в процентах
            discount: 30,
            // Ограничения предложения
            conditions: "Специальная цена на первую процедуру. Необходимо предварительно проконсультироваться со специалистом.",
            // Вес при сортировке по популярности
            popular: 7
        },
        {
            // Номер записи
            id: 5,
            // Заголовок предложения
            title: "Ламинирование ресниц",
            // Группа услуг каталога
            category: "Ресницы",
            // Путь к обложке акции
            image: "images/offers/lashes.jpg",
            // Стоимость до применения скидки
            oldPrice: 3000,
            // Итоговая цена предложения
            newPrice: 2100,
            // Кто оказывает услугу
            provider: "Мастер Мария",
            // Где действует акция
            location: "Москва, ул. Покровка, 16",
            // Размер скидки в процентах
            discount: 30,
            // Ограничения предложения
            conditions: "Акционная стоимость для новых клиентов. Включает ламинирование и уход.",
            // Вес при сортировке по популярности
            popular: 6
        },
        {
            // Номер записи
            id: 6,
            // Заголовок предложения
            title: "Массаж лица",
            // Группа услуг каталога
            category: "Массаж",
            // Путь к обложке акции
            image: "images/offers/massage.jpg",
            // Стоимость до применения скидки
            oldPrice: 3500,
            // Итоговая цена предложения
            newPrice: 2500,
            // Кто оказывает услугу
            provider: "Velvet Skin Studio",
            // Где действует акция
            location: "Москва, ул. Лесная, 7",
            // Размер скидки в процентах
            discount: 29,
            // Ограничения предложения
            conditions: "Предложение действует при предварительной записи. Продолжительность процедуры — 60 минут.",
            // Вес при сортировке по популярности
            popular: 5
        }
    ];

    // Формирование карточек
    function renderOffers(list) {

        // Превращаем каждое предложение в карточку со скидкой и кнопкой
        offersGrid.innerHTML = list.map(offer => `
            <article class="offer-card">

                <div class="offer-image-wrapper">
                    <img 
                        src="${offer.image}" 
                        alt="${offer.title}" 
                        class="offer-image"
                        loading="lazy"
                    >

                    <span class="offer-discount">
                        −${offer.discount}%
                    </span>
                </div>

                <div class="offer-content">

                    <div class="offer-category">
                        ${offer.category}
                    </div>

                    <h3 class="offer-title">
                        ${offer.title}
                    </h3>

                    <div class="offer-prices">
                        <span class="offer-new-price">
                            ${offer.newPrice.toLocaleString("ru-RU")} ₽
                        </span>

                        <span class="offer-old-price">
                            ${offer.oldPrice.toLocaleString("ru-RU")} ₽
                        </span>
                    </div>

                    <div class="offer-provider">
                        <span class="offer-provider-name">
                            ${offer.provider}
                        </span>

                        <span class="offer-location">
                            📍 ${offer.location}
                        </span>
                    </div>

                    <div class="offer-conditions">
                        <strong>Условия акции:</strong><br>
                        ${offer.conditions}
                    </div>

                    <button 
                        class="offer-button"
                        data-offer-id="${offer.id}"
                    >
                        Записаться
                    </button>

                </div>

            </article>
        `).join("");
    }

    // Сортировка
    function sortOffers() {

        // Сортируем копию, сохраняя исходный порядок данных
        let sortedOffers = [...offers];

        // Читаем режим из выпадающего списка
        switch (sortSelect.value) {

            // При выборе скидки сравниваем проценты
            case "discount":
                // Сначала показываем самые большие скидки.
                sortedOffers.sort((a, b) => b.discount - a.discount);
                // Завершаем обработку скидок
                break;

            // В режиме цены учитываем стоимость после скидки
            case "price":
                // Показываем сначала более дешёвые акции
                sortedOffers.sort((a, b) => a.newPrice - b.newPrice);
                // Завершаем сортировку по цене
                break;

            // Для остальных значений используем популярность
            default:
                // Чем больше показатель, тем выше карточка
                sortedOffers.sort((a, b) => b.popular - a.popular);
        }

        // Показываем отсортированный список
        renderOffers(sortedOffers);
    }

    // Обработка сортировки
    sortSelect.addEventListener("change", sortOffers);

    // Обработка кнопок записи
    offersGrid.addEventListener("click", function (event) {

        // Находим кнопку по элементу, на который нажали
        const button = event.target.closest(".offer-button");

        // Игнорируем нажатия вне кнопок
        if (!button) return;

        // Читаем номер акции из разметки
        const offerId = Number(button.dataset.offerId);
        // Находим условия по номеру
        const offer = offers.find(item => item.id === offerId);

        // Пропускаем неизвестное предложение
        if (!offer) return;

        // Проверяем вход перед показом выбранной акции
        if (!window.ClearBeautyAuth || !ClearBeautyAuth.isLoggedIn()) {
            // После входа возвращаем на страницу предложений
            ClearBeautyAuth.requireAuth("offers.html");
            // Выходим из обработчика
            return;
        }

        // Пока кнопка только показывает условия акции. Запись в базе она не создаёт.
        alert(
            // Начинаем с подтверждения выбора
            "Вы выбрали предложение:\n\n" +
        // Добавляем название услуги
        offer.title + "\n" +
        // Указываем исполнителя
        offer.provider + "\n" +
        // Завершаем описание ценой со скидкой в рублях
        "Цена: " + offer.newPrice.toLocaleString("ru-RU") + " ₽\n\n" +
        // Поясняем, что онлайн-запись по акции пока недоступна
        "Функцию записи подключим следующим этапом."
        );
    });

    // Первоначальное отображение
    sortOffers();

});
