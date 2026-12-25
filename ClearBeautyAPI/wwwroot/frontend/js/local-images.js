// Локальные фото вместо внешних ссылок
window.ClearBeautyImages = {
    // Индивидуальные фото по id / имени
    overrides: {
        // Указываем снимок мастера с номером 25
        25: "images/masters/aigul-slovo.png?v=4",
        // Для поиска по имени используем тот же снимок
        "айгуль": "images/masters/aigul-slovo.png?v=4"
    },

    // Подбираем портрет по номеру или имени
    masterPhoto: function (id, name) {
        // Ищем индивидуальную фотографию по номеру
        const byId = this.overrides[Number(id)];
        // Явно назначенное фото имеет приоритет
        if (byId) return byId;
        // Пробуем найти фото по имени без лишних пробелов
        const byName = this.overrides[String(name || "").trim().toLowerCase()];
        // Используем найденное совпадение по имени
        if (byName) return byName;

        // Распределяем номера мастеров по восьми стандартным фото
        const n = ((Math.abs(Number(id) || 1) - 1) % 8) + 1;
        // Дополняем номер нулём до двух цифр для имени файла
        return "images/masters/master-" + String(n).padStart(2, "0") + ".jpg";
    },

    // Решаем, какое фото взять из анкеты
    resolveMasterPhoto: function (master) {
        // Проверяем, задан ли путь к фотографии в анкете
        const external = master && (master.imageUrl || master.ImageUrl || "");
        // Оставляем локальную картинку или загруженное изображение
        if (external && !/^https?:\/\//i.test(external) && !String(external).includes("master-0")) return external;
        // В остальных случаях подбираем фото по номеру и имени
        return this.masterPhoto(master && (master.id || master.Id), master && (master.name || master.Name));
    },

    // Подбираем примеры работ по профессии
    portfolioFor: function (specialization, id) {
        // Приводим специализацию к нижнему регистру для поиска по словам
        const spec = String(specialization || "").toLowerCase();
        // Готовим общий набор снимков услуг
        const pool = [
            // Пример маникюра
            "images/offers/manicure.jpg",
            // Фото стрижки
            "images/offers/haircut.jpg",
            // Пример оформления бровей
            "images/offers/brows.jpg",
            // Уход за лицом
            "images/offers/face-care.jpg",
            // Пример работы с ресницами
            "images/offers/lashes.jpg",
            // Иллюстрация массажа
            "images/offers/massage.jpg"
        ];

        // Для неизвестной специальности оставляем весь набор
        let preferred = pool.slice();
        // Для ногтевых услуг выбираем подборку с маникюром
        if (spec.includes("маник") || spec.includes("педик")) preferred = ["images/offers/manicure.jpg", "images/offers/lashes.jpg", "images/offers/brows.jpg"];
        // Для парикмахера ставим на первое место стрижку
        else if (spec.includes("стриж") || spec.includes("волос") || spec.includes("парик") || spec.includes("окраш")) preferred = ["images/offers/haircut.jpg", "images/offers/brows.jpg", "images/offers/face-care.jpg"];
        // Подбираем примеры оформления бровей
        else if (spec.includes("бров")) preferred = ["images/offers/brows.jpg", "images/offers/lashes.jpg", "images/offers/face-care.jpg"];
        // Выбираем фото для мастера по ресницам
        else if (spec.includes("ресниц") || spec.includes("lash")) preferred = ["images/offers/lashes.jpg", "images/offers/brows.jpg", "images/offers/manicure.jpg"];
        // Для ухода за лицом используем подборку косметолога
        else if (spec.includes("космет") || spec.includes("лиц")) preferred = ["images/offers/face-care.jpg", "images/offers/massage.jpg", "images/offers/brows.jpg"];
        // Подбираем иллюстрации для массажа
        else if (spec.includes("массаж")) preferred = ["images/offers/massage.jpg", "images/offers/face-care.jpg", "images/offers/haircut.jpg"];
        // Выбираем примеры для визажиста
        else if (spec.includes("макияж") || spec.includes("визаж")) preferred = ["images/offers/lashes.jpg", "images/offers/face-care.jpg", "images/offers/brows.jpg"];

        // Номер мастера задаёт порядок фото, поэтому при обновлении страницы он сохраняется.
        const shift = Math.abs(Number(id) || 0) % preferred.length;
        // Возвращаем три фото для галереи
        return [
            // Начинаем со снимка на выбранной позиции
            preferred[shift % preferred.length],
            // Следом берём соседнее фото, при необходимости с начала списка
            preferred[(shift + 1) % preferred.length],
            // Замыкаем подборку третьим снимком
            preferred[(shift + 2) % preferred.length]
        ];
    }
};
