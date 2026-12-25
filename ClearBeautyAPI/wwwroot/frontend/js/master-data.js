// Храним анкеты и заявки мастеров в браузере
window.ClearBeautyMasterData = (function () {
    // Выделяем отдельный ключ для анкет
    const KEY = "clearBeautyMasterProfiles";
    // Заявки храним отдельно от полей мастера
    const BOOKINGS_KEY = "clearBeautyMasterBookings";

    // Читаем объект с заданной заменой при ошибке
    function readJson(key, fallback) {
        // При ошибке переходим к обработчику catch
        try {
            // Разбираем сохранённую строку в объект
            const raw = JSON.parse(localStorage.getItem(key) || "null");
            // Подставляем запасное значение для пустого ключа
            return raw == null ? fallback : raw;
        // Учитываем повреждённые записи
        } catch {
            // При ошибке возвращаем исходный вариант
            return fallback;
        }
    }

    // Записываем данные в браузер
    function writeJson(key, value) {
        // Переводим объект в строку перед сохранением
        localStorage.setItem(key, JSON.stringify(value));
    }

    // Получаем весь набор анкет
    function readAll() {
        // При первом открытии берём пустой справочник
        const raw = readJson(KEY, {});
        // Отбрасываем записи неподходящего типа
        return raw && typeof raw === "object" ? raw : {};
    }

    // Сохраняем анкеты после правок
    function writeAll(map) {
        // Заменяем сохранённый справочник обновлённым
        writeJson(KEY, map);
    }

    // Загружаем заявки по владельцам анкет
    function readBookingsMap() {
        // Подставляем пустой объект при отсутствии записей
        const raw = readJson(BOOKINGS_KEY, {});
        // Проверяем формат полученных данных
        return raw && typeof raw === "object" ? raw : {};
    }

    // Сохраняем обновлённые списки визитов
    function writeBookingsMap(map) {
        // Записываем их под отдельным ключом
        writeJson(BOOKINGS_KEY, map);
    }

    // Формируем номер для анкеты из браузера
    function localId(userId) {
        // Префикс local отличает его от номера из базы
        return "local-" + String(userId);
    }

    // Задаём начальное состояние анкеты
    function emptyProfile(user) {
        // Если у мастера ещё нет анкеты, подставляем имя из аккаунта.
        const name = [user.firstName, user.lastName].filter(Boolean).join(" ").trim() || "Мастер";
        // Сразу задаём поля, с которыми работает редактор
        return {
            // Номер записи
            id: localId(user.id),
            // Номер аккаунта владельца
            userId: user.id,
            // Имя для показа на странице
            name,
            // Путь к фотографии анкеты
            imageUrl: "",
            // Основное направление работы
            specialization: "",
            // Рассказ мастера о себе
            description: "",
            // Опыт работы для публичного профиля
            experience: "",
            // Адрес приёма клиентов
            address: "",
            // Место работы мастера
            salon: "",
            // Район для поиска на карте
            district: "",
            // Услуги с ценами и длительностью
            services: [],
            // Фотографии выполненных работ
            portfolio: [],
            // Комментарии посетителей
            reviews: [],
            // Оценка мастера для каталога
            rating: 5,
            // Количество отзывов для подписи рейтинга
            reviewsCount: 0,
            // Доступность записи через сайт
            onlineBooking: true,
            // Широта точки на карте
            lat: 55.75,
            // Долгота точки на карте
            lng: 37.62
        };
    }

    // Ищем анкету по аккаунту
    function getByUserId(userId) {
        // Без номера пользователя искать нечего
        if (userId == null) return null;
        // Читаем справочник анкет
        const map = readAll();
        // По строковому ключу возвращаем анкету или null
        return map[String(userId)] || null;
    }

    // Ищем мастера по номеру карточки
    function getById(id) {
        // Отсекаем пустой номер
        if (id == null) return null;
        // Приводим ключ к формату хранилища
        const key = String(id);
        // Загружаем сохранённые профили
        const map = readAll();
        // Сначала проверяем прямое совпадение ключа
        if (map[key]) return map[key];
        // Получаем сами анкеты для перебора
        const values = Object.values(map);
        // Проверяем номера внутри каждой анкеты
        return values.find(p => String(p.id) === key) || null;
    }

    // Определяем владельца карточки для привязки заявки
    function resolveUserIdFromMasterId(masterId) {
        // Ищем профиль выбранного мастера
        const profile = getById(masterId);
        // Возвращаем номер аккаунта найденного мастера
        return profile ? profile.userId : null;
    }

    // Открываем анкету вошедшего мастера
    function getCurrent() {
        // Без функций входа определить владельца нельзя
        if (!window.ClearBeautyAuth) return null;
        // Проверяем текущий аккаунт
        const user = ClearBeautyAuth.getCurrentUser();
        // Пропускаем гостей и клиентов
        if (!user || user.role !== "master") return null;
        // При первом открытии создаём недостающую анкету
        return getByUserId(user.id) || ensureForUser(user);
    }

    // Гарантируем одну анкету на одного пользователя в браузере
    function ensureForUser(user) {
        // Для гостя анкета не создаётся
        if (!user) return null;
        // Получаем все локальные профили
        const map = readAll();
        // Используем номер пользователя как ключ
        const uid = String(user.id);
        // Проверяем, открывается ли кабинет впервые
        if (!map[uid]) {
            // Создаём анкету с начальными полями
            map[uid] = emptyProfile(user);
            // Запоминаем её для следующих посещений
            writeAll(map);
        }
        // Возвращаем готовую анкету
        return map[uid];
    }

    // Сохраняем анкету в браузере. Отправкой на сервер занимается кабинет мастера.
    function save(profile) {
        // Пропускаем данные без привязки к пользователю
        if (!profile || profile.userId == null) throw new Error("Нет профиля мастера");
        // Загружаем справочник перед заменой одной записи
        const map = readAll();
        // Находим ключ владельца
        const uid = String(profile.userId);
        // Собираем полную версию анкеты
        map[uid] = {
            // Добавляем значения по умолчанию для отсутствующих полей
            ...emptyProfile({ id: profile.userId, firstName: profile.name }),
            // Отдаём приоритет данным из формы
            ...profile,
            // Номер записи
            id: localId(profile.userId),
            // Номер аккаунта владельца
            userId: profile.userId,
            // Услуги с ценами и длительностью
            services: Array.isArray(profile.services) ? profile.services : [],
            // Фотографии выполненных работ
            portfolio: Array.isArray(profile.portfolio) ? profile.portfolio : [],
            // Комментарии посетителей
            reviews: Array.isArray(profile.reviews) ? profile.reviews : []
        };
        // Записываем изменения в хранилище
        writeAll(map);
        // Возвращаем итоговый профиль
        return map[uid];
    }

    // Отбираем анкеты для показа на сайте
    function listLocalMasters() {
        // Оставляем записи с номером и именем
        return Object.values(readAll()).filter(p => p && p.id && p.name);
    }

    // Преобразуем сохранённую анкету в карточку каталога
    function toCatalogItem(profile) {
        // Собираем поля, которые ожидает общий шаблон
        return {
            // Номер записи
            id: profile.id,
            // Имя для показа на странице
            name: profile.name,
            // Основное направление работы
            specialization: profile.specialization || "Бьюти-мастер",
            // Рассказ мастера о себе
            description: profile.description || "",
            // Опыт работы для публичного профиля
            experience: profile.experience || "",
            // Адрес приёма клиентов
            address: profile.address || "",
            // Место работы мастера
            salon: profile.salon || "",
            // Район для поиска на карте
            district: profile.district || "",
            // Путь к фотографии анкеты
            imageUrl: profile.imageUrl || "",
            // Услуги с ценами и длительностью
            services: profile.services || [],
            // Фотографии выполненных работ
            portfolio: (profile.portfolio || []).map(p => (typeof p === "string" ? p : p.imageUrl)).filter(Boolean),
            // Комментарии посетителей
            reviews: profile.reviews || [],
            // Оценка мастера для каталога
            rating: profile.rating == null ? 5 : profile.rating,
            // Количество отзывов для подписи рейтинга
            reviewsCount: (profile.reviews || []).length,
            // Доступность записи через сайт
            onlineBooking: profile.onlineBooking !== false,
            // Широта точки на карте
            lat: profile.lat || 55.75,
            // Долгота точки на карте
            lng: profile.lng || 37.62,
            // Признак анкеты из браузера
            isLocalMaster: true,
            // Номер аккаунта владельца
            userId: profile.userId
        };
    }

    // Читаем заявки конкретного мастера из браузера
    function getBookingsForUser(userId) {
        // Если мастер неизвестен, список пуст
        if (userId == null) return [];
        // Находим заявки по номеру аккаунта
        const list = readBookingsMap()[String(userId)];
        // Сортируем копию списка, чтобы сначала показать новые заявки.
        return Array.isArray(list) ? list.slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))) : [];
    }

    // Получаем заявки для открытого кабинета
    function getBookingsForCurrentMaster() {
        // Без модуля входа оставляем список пустым
        if (!window.ClearBeautyAuth) return [];
        // Узнаём текущего пользователя
        const user = ClearBeautyAuth.getCurrentUser();
        // Заявки мастера показываем только в его роли
        if (!user || user.role !== "master") return [];
        // Загружаем список по номеру вошедшего мастера
        return getBookingsForUser(user.id);
    }

    // Вычисляем число новых заявок
    function getUnreadCount(userId) {
        // Для счётчика берём только заявки, которые мастер ещё не открыл.
        return getBookingsForUser(userId).filter(b => !b.read).length;
    }

    // Создаём заявку на услугу выбранного мастера
    function addBooking(masterId, payload) {
        // Находим анкету по переданному номеру
        const profile = getById(masterId);
        // Сообщаем, если карточка больше недоступна
        if (!profile) throw new Error("Мастер не найден");

        // По номеру услуги находим её описание в анкете
        const service = (profile.services || []).find(s => String(s.id) === String(payload.serviceId));
        // Собираем сведения о клиенте, услуге и времени
        const booking = {
            // Номер записи
            id: Date.now(),
            // Номер анкеты мастера
            masterId: profile.id,
            // Номер аккаунта, привязанного к мастеру
            masterUserId: profile.userId,
            // Номер выбранной услуги
            serviceId: payload.serviceId,
            // Название услуги на момент записи
            serviceName: service ? service.name : (payload.serviceName || "Услуга"),
            // Стоимость выбранной услуги
            servicePrice: service ? service.price : null,
            // Имя посетителя в заявке
            clientName: String(payload.clientName || "").trim(),
            // Контактный номер посетителя
            clientPhone: String(payload.clientPhone || "").trim(),
            // Начало визита в общем формате даты и времени
            bookingDate: payload.bookingDate,
            // Момент создания записи
            createdAt: new Date().toISOString(),
            // Отметка о просмотре заявки
            read: false
        };

        // Читаем списки всех мастеров
        const map = readBookingsMap();
        // Привязываем визит к владельцу анкеты
        const uid = String(profile.userId);
        // При первой заявке начинаем с пустого списка
        const list = Array.isArray(map[uid]) ? map[uid] : [];
        // Ставим новую заявку первой
        list.unshift(booking);
        // Обновляем список нужного мастера
        map[uid] = list;
        // Сохраняем заявки на этом устройстве
        writeBookingsMap(map);
        // Возвращаем созданную заявку для подтверждения
        return booking;
    }

    // Помечаем одну заявку прочитанной
    function markBookingRead(userId, bookingId) {
        // Загружаем текущее состояние заявок
        const map = readBookingsMap();
        // Находим владельца списка
        const uid = String(userId);
        // Берём его заявки или пустой массив
        const list = Array.isArray(map[uid]) ? map[uid] : [];
        // Меняем отметку только у записи с нужным номером
        map[uid] = list.map(b => String(b.id) === String(bookingId) ? { ...b, read: true } : b);
        // Сохраняем результат для счётчика
        writeBookingsMap(map);
    }

    // Снимаем отметку о новых заявках сразу со всего списка
    function markAllBookingsRead(userId) {
        // Читаем сохранённые записи
        const map = readBookingsMap();
        // Выбираем ключ мастера
        const uid = String(userId);
        // Получаем его список для обновления
        const list = Array.isArray(map[uid]) ? map[uid] : [];
        // Копируем каждую запись с отметкой о прочтении
        map[uid] = list.map(b => ({ ...b, read: true }));
        // Сохраняем новые отметки
        writeBookingsMap(map);
    }

    // Уменьшаем выбранный снимок перед сохранением
    function readImageFile(file, maxWidth) {
        // Ждём чтения файла и обработки изображения
        return new Promise((resolve, reject) => {
            // Проверяем наличие файла и тип содержимого
            if (!file || !file.type.startsWith("image/")) {
                // Объясняем, что нужен файл изображения
                reject(new Error("Выберите изображение"));
                // Выходим из обработчика
                return;
            }
            // Создаём средство чтения файла в браузере
            const reader = new FileReader();
            // Сообщаем об ошибке доступа к файлу
            reader.onerror = () => reject(new Error("Не удалось прочитать файл"));
            // После чтения проверяем сам снимок
            reader.onload = () => {
                // Создаём изображение для определения размеров
                const img = new Image();
                // Отдельно сообщаем о повреждённой картинке
                img.onerror = () => reject(new Error("Некорректное изображение"));
                // Меняем размер после загрузки пикселей
                img.onload = () => {
                    // Без заданного ограничения используем 900 пикселей
                    const limit = maxWidth || 900;
                    // Уменьшаем широкие снимки, маленькие оставляем как есть
                    const scale = Math.min(1, limit / img.width);
                    // Округляем ширину минимум до одного пикселя
                    const w = Math.max(1, Math.round(img.width * scale));
                    // Сохраняем пропорции при расчёте высоты
                    const h = Math.max(1, Math.round(img.height * scale));
                    // Создаём невидимое полотно для обработки
                    const canvas = document.createElement("canvas");
                    // Задаём ширину результата
                    canvas.width = w;
                    // Выставляем рассчитанную высоту
                    canvas.height = h;
                    // Получаем инструменты рисования на плоскости
                    const ctx = canvas.getContext("2d");
                    // Рисуем снимок в новых размерах
                    ctx.drawImage(img, 0, 0, w, h);
                    // Возвращаем JPEG в виде строки для сохранения в анкете
                    resolve(canvas.toDataURL("image/jpeg", 0.82));
                };
                // Передаём прочитанный файл декодеру изображения
                img.src = reader.result;
            };
            // Запускаем чтение файла как строки с данными
            reader.readAsDataURL(file);
        });
    }

    // Открываем функции анкет и заявок остальным страницам
    return {
        // Формируем номер с префиксом local
        localId,
        // Ищем локальную карточку по её номеру
        getById,
        // Находим анкету по аккаунту
        getByUserId,
        // Находим номер аккаунта по карточке мастера
        resolveUserIdFromMasterId,
        // Берём профиль работающего сейчас мастера
        getCurrent,
        // Создаём анкету только при первом обращении
        ensureForUser,
        // Сохраняем поля локальной анкеты
        save,
        // Получаем сохранённые в браузере карточки
        listLocalMasters,
        // Приводим анкету к формату каталога
        toCatalogItem,
        // Добавляем визит к выбранному мастеру
        addBooking,
        // Открываем записи по номеру владельца
        getBookingsForUser,
        // Получаем визиты вошедшего мастера
        getBookingsForCurrentMaster,
        // Получаем число непрочитанных заявок
        getUnreadCount,
        // Снимаем отметку о новой заявке по её номеру
        markBookingRead,
        // Отмечаем сразу все заявки просмотренными
        markAllBookingsRead,
        // Готовим снимок к сохранению в анкете
        readImageFile
    };
})();
