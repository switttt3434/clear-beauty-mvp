// Запускаем каталог после загрузки страницы
document.addEventListener("DOMContentLoaded", async function () {
    // ==========================================
    // 1. ЭЛЕМЕНТЫ СТРАНИЦЫ
    // ==========================================
    // Берём текст поиска из шапки страницы
    const searchInput = document.querySelector(".header-search input");
    // Находим сетку по номеру элемента или классу оформления
    const mastersGrid = document.getElementById("masters-grid") || document.querySelector(".masters-grid");
    // Подключаем ограничение стоимости услуги
    const priceSlider = document.querySelector(".filters input.price-range");
    // Находим варианты минимального рейтинга
    const ratingButtons = document.querySelectorAll(".rating-option");
    // Берём список способов сортировки
    const sortingSelect = document.querySelector(".sorting select");
    // Подключаем кнопку очистки фильтров
    const resetButton = document.querySelector(".reset-filters");
    // Здесь показываем число найденных мастеров
    const mastersHeading = document.querySelector(".masters-heading h2");

    // Находим кнопку открытия карты
    const openMapBtn = document.getElementById("open-map-filter");
    // Здесь кратко показываем подтверждённый радиус
    const mapFilterSummary = document.getElementById("map-filter-summary");
    // Получаем окно поиска по расстоянию
    const mapModal = document.getElementById("map-filter-modal");
    // Берём ползунок выбора километров
    const mapRadiusSlider = document.getElementById("map-radius-slider");
    // Здесь показываем число с ползунка
    const mapRadiusValue = document.getElementById("map-radius-value");
    // Находим кнопку определения координат
    const mapLocateBtn = document.getElementById("map-locate-btn");
    // Получаем кнопку подтверждения радиуса
    const mapFilterApply = document.getElementById("map-filter-apply");
    // Находим сброс ограничения расстояния
    const mapFilterClear = document.getElementById("map-filter-clear");
    // Готовим подсказку о числе мастеров в круге
    const mapModalHint = document.getElementById("map-modal-hint");

    // ==========================================
    // 2. ГЕО / КАРТА
    // ==========================================
    // Задаём центр города для карты до определения местоположения
    const CITY_CENTER = { lat: 56.852744, lng: 53.211463 };
    // Привязываем районы к примерным координатам
    const DISTRICT_COORDS = {
        // Ориентир для района "центр"
        "центр": { lat: 56.8498, lng: 53.2045 },
        // Ориентир для района "центральный"
        "центральный": { lat: 56.8498, lng: 53.2045 },
        // Ориентир для района "ленинский"
        "ленинский": { lat: 56.8412, lng: 53.1804 },
        // Ориентир для района "октябрьский"
        "октябрьский": { lat: 56.8705, lng: 53.2268 },
        // Ориентир для района "первомайский"
        "первомайский": { lat: 56.8356, lng: 53.2471 },
        // Ориентир для района "устиновский"
        "устиновский": { lat: 56.8709, lng: 53.2915 },
        // Ориентир для района "индустриальный"
        "индустриальный": { lat: 56.8624, lng: 53.1702 }
    };

    // Храним общий список до применения фильтров
    let mastersData = [];
    // Начинаем поиск от центра города
    let userLocation = { ...CITY_CENTER };
    // При первом открытии предлагаем радиус пять километров
    let draftRadiusKm = 5;
    // До подтверждения ограничение отсутствует
    let appliedRadiusKm = null;
    // Пока показываем все расстояния
    let distanceFilterEnabled = false;

    // Создаём карту только при первом открытии
    let mapInstance = null;
    // Здесь будет отметка пользователя
    let userMarker = null;
    // Здесь храним границу поиска
    let radiusCircle = null;
    // Группируем точки мастеров для совместного обновления
    let mastersLayer = null;
    // Запоминаем текущую загрузку библиотеки карты
    let leafletLoading = null;
    // Находим место для сообщения о загрузке карты
    const mapPlaceholder = document.getElementById("distance-map-placeholder");

    // Пробуем несколько источников на случай недоступности одного из них
    const LEAFLET_SOURCES = [
        // Первым запрашиваем Leaflet с jsDelivr
        { css: "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css", js: "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js" },
        // При сбое пробуем cdnjs
        { css: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css", js: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js" },
        // Последним пробуем unpkg
        { css: "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css", js: "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" }
    ];

    // Подключаем стили карты по ссылке
    function loadStylesheet(href) {
        // Даём вызывающему коду дождаться загрузки CSS
        return new Promise((resolve, reject) => {
            // Пропускаем повторное подключение тех же стилей
            if (document.querySelector(`link[data-leaflet-css="${href}"]`)) { resolve(); return; }
            // Создаём ссылку на файл стилей
            const link = document.createElement("link");
            // Сообщаем браузеру тип файла
            link.rel = "stylesheet";
            // Указываем адрес таблицы стилей
            link.href = href;
            // Отмечаем источник для поиска уже подключённого файла
            link.dataset.leafletCss = href;
            // Подтверждаем готовность оформления
            link.onload = () => resolve();
            // При сбое передаём адрес недоступного файла
            link.onerror = () => reject(new Error("CSS " + href));
            // Добавление в head запускает загрузку
            document.head.appendChild(link);
        });
    }

    // Загружаем код карты по требованию
    function loadScript(src) {
        // Ждём события загрузки скрипта
        return new Promise((resolve, reject) => {
            // Если объект L уже доступен, библиотека готова
            if (typeof L !== "undefined") { resolve(); return; }
            // Проверяем наличие скрипта с таким адресом
            const existing = document.querySelector(`script[data-leaflet-js="${src}"]`);
            // Проверяем, началось ли подключение раньше
            if (existing) {
                // Дожидаемся уже добавленного скрипта
                existing.addEventListener("load", () => resolve());
                // Учитываем ошибку ранее начатой загрузки
                existing.addEventListener("error", () => reject(new Error("JS " + src)));
                // Выходим из обработчика
                return;
            }
            // Создаём элемент подключения Leaflet
            const script = document.createElement("script");
            // Передаём ему адрес библиотеки
            script.src = src;
            // Разрешаем странице загружаться параллельно
            script.async = true;
            // Помечаем элемент адресом для повторного поиска
            script.dataset.leafletJs = src;
            // Сигнализируем о готовности кода
            script.onload = () => resolve();
            // Передаём ошибку для выбора другого источника
            script.onerror = () => reject(new Error("JS " + src));
            // Начинаем загрузку библиотеки
            document.head.appendChild(script);
        });
    }

    // Подбираем доступный источник карты
    async function loadLeaflet() {
        // Повторно используем уже загруженный Leaflet
        if (typeof L !== "undefined") return true;
        // Параллельные вызовы ждут тот же результат
        if (leafletLoading) return leafletLoading;
        // Запускаем одну общую попытку загрузки
        leafletLoading = (async () => {
            // Запомним последнюю ошибку для диагностики
            let lastError = null;
            // Проверяем источники по очереди
            for (const source of LEAFLET_SOURCES) {
                // При ошибке переходим к обработчику catch
                try {
                    // Сначала дожидаемся оформления карты
                    await loadStylesheet(source.css);
                    // Затем подключаем её функции
                    await loadScript(source.js);
                    // Убеждаемся, что доступен объект L
                    if (typeof L !== "undefined") return true;
                // После сбоя сохраняем причину и переходим к следующему адресу
                } catch (err) { lastError = err; }
            }
            // Записываем причину отказа всех источников
            console.error("Не удалось загрузить Leaflet", lastError);
            // Сообщаем окну карты о недоступности библиотеки
            return false;
        })();
        // Возвращаем общее ожидание загрузки
        return leafletLoading;
    }

    // Считаем расстояние между координатами по поверхности Земли
    function haversineKm(a, b) {
        // Тригонометрические функции принимают радианы
        const toRad = deg => (deg * Math.PI) / 180;
        // Используем средний радиус Земли в километрах
        const R = 6371;
        // Находим разницу широт
        const dLat = toRad(b.lat - a.lat);
        // Находим разницу долгот
        const dLng = toRad(b.lng - a.lng);
        // Преобразуем широту первой точки
        const lat1 = toRad(a.lat);
        // Преобразуем широту второй точки
        const lat2 = toRad(b.lat);
        // Учитываем, что меридианы сходятся к полюсам
        const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
        // Умножаем угол между точками на радиус Земли
        return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
    }

    // Получаем постоянное число для расположения метки
    function idSeed(id) {
        // Пробуем прочитать номер как число
        const n = Number(id);
        // Числовые номера используем напрямую
        if (Number.isFinite(n) && !String(id).startsWith("local-")) return Math.abs(n);
        // Для локальных номеров берём весь текст
        const s = String(id || "");
        // Начинаем расчёт с нуля
        let h = 0;
        // Учитываем код каждой буквы и ограничиваем результат 32 битами
        for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
        // Вместо нуля берём единицу
        return h || 1;
    }

    // Выбираем положение мастера на карте
    function coordsForMaster(master) {
        // Проверяем, есть ли свои координаты у анкеты из браузера
        if (master.isLocalMaster && master.lat != null && master.lng != null) {
            // Возвращаем указанные широту и долготу
            return { lat: Number(master.lat), lng: Number(master.lng) };
        }
        // Готовим название района для поиска
        const districtKey = String(master.district || "").toLowerCase().trim();
        // Точка примерная: сдвигаем её от центра района по номеру мастера, чтобы метки не совпадали.
        const base = DISTRICT_COORDS[districtKey] || CITY_CENTER;
        // По номеру закрепляем положение между обновлениями
        const id = idSeed(master.id);
        // Вычисляем направление смещения в радианах
        const angle = ((id * 47) % 360) * (Math.PI / 180);
        // Задаём небольшой отступ в градусах
        const radius = 0.004 + ((id * 13) % 7) * 0.0012;
        // Разносим метки вокруг центра района, поэтому адрес показан приблизительно
        return { lat: base.lat + Math.cos(angle) * radius, lng: base.lng + Math.sin(angle) * radius };
    }

    // Здесь администратор хранит дополнения к анкетам
    const ADMIN_META_KEY = "clearBeautyAdminMasters";
    // Читаем правки администратора в браузере
    function getAdminMetaMap() {
        // При ошибке переходим к обработчику catch
        try {
            // Разбираем сохранённые данные по мастерам
            const raw = JSON.parse(localStorage.getItem(ADMIN_META_KEY) || "{}");
            // Проверяем, что получили объект
            return raw && typeof raw === "object" ? raw : {};
        // При повреждённой записи продолжаем без дополнений
        } catch { return {}; }
    }

    // Подготавливаем мастера к показу в каталоге
    function enrichMaster(raw, adminMetaMap = getAdminMetaMap()) {
        // Учитываем оба написания номера
        const id = raw.id ?? raw.Id;
        // Находим сохранённые дополнения по номеру
        const meta = adminMetaMap[id] || adminMetaMap[String(id)] || {};
        // Передаём уточнённые данные для размещения метки
        const coords = coordsForMaster({ ...raw, district: raw.district ?? raw.District ?? meta.district, id });
        // Считаем километры от выбранной точки
        const distance = haversineKm(userLocation, coords);
        // Находим самую доступную услугу
        const minPrice = ClearBeautyCards.minPrice(raw);
        // Проверяем оценку, сохранённую администратором
        const ratingFromMeta = meta.rating != null ? Number(meta.rating) : null;
        // Отдельно проверяем балл из ответа сервера
        const ratingFromApi = raw.rating != null ? Number(raw.rating) : null;

        // Подготавливаем стабильный номер для выбора фото
        const seed = idSeed(id);
        // Ищем фото в анкете и локальных дополнениях
        const rawImage = raw.imageUrl || meta.imageUrl || "";
        // Учитываем собственное фото локального мастера
        const resolvedImage = raw.isLocalMaster && rawImage
            // Оставляем собственный снимок локального мастера
            ? rawImage
            // Проверяем доступность модуля фотографий
            : (window.ClearBeautyImages
                // Подбираем местный снимок по данным карточки
                ? ClearBeautyImages.resolveMasterPhoto({
                    // Номер записи
                    id,
                    // Имя для показа на странице
                    name: raw.name ?? raw.Name ?? meta.name,
                    // Путь к фотографии анкеты
                    imageUrl: rawImage
                })
                // Без модуля фотографий берём исходную ссылку
                : rawImage);

        // Собираем все поля карточки в одном формате
        return {
            // Сохраняем исходные данные и единое написание номера
            ...raw, id,
            // Признак анкеты из браузера
            isLocalMaster: !!raw.isLocalMaster,
            // Имя для показа на странице
            name: raw.name ?? raw.Name ?? meta.name,
            // Основное направление работы
            specialization: raw.specialization ?? raw.Specialization ?? meta.specialization ?? meta.category,
            // Район для поиска на карте
            district: raw.district ?? raw.District ?? meta.district ?? "",
            // Адрес приёма клиентов
            address: raw.address ?? raw.Address ?? meta.address ?? "",
            // Широта точки на карте
            lat: coords.lat, lng: coords.lng, distance,
            // Оценка мастера для каталога
            rating: ratingFromApi ?? ratingFromMeta ?? null,
            // Количество отзывов для подписи рейтинга
            reviewsCount: raw.reviewsCount ?? 0,
            // Место работы мастера
            salon: raw.salon || raw.address || raw.Address || meta.address || raw.district || raw.District || meta.district || "",
            // Путь к фотографии анкеты
            imageUrl: resolvedImage || (window.ClearBeautyImages ? ClearBeautyImages.masterPhoto(seed, raw.name) : "images/masters/master-01.jpg"),
            // Доступность записи через сайт
            onlineBooking: meta.online != null ? Boolean(meta.online) : (raw.onlineBooking !== false),
            // Доступность выезда к клиенту
            homeVisit: meta.home != null ? Boolean(meta.home) : Boolean(raw.homeVisit),
            // Работает ли мастер сейчас
            openNow: meta.workingNow != null ? Boolean(meta.workingNow) : (raw.openNow !== false),
            // Минимальная стоимость среди услуг
            minPrice
        };
    }

    // Пересчитываем расстояния при перемещении центра поиска
    function recomputeDistances() {
        // Обновляем километры у всех карточек
        mastersData = mastersData.map(m => ({ ...m, distance: haversineKm(userLocation, { lat: m.lat, lng: m.lng }) }));
    }

    // Обновляем подпись кнопки выбора расстояния
    function updateMapFilterSummary() {
        // Без подписи или кнопки пропускаем обновление
        if (!mapFilterSummary || !openMapBtn) return;
        // Проверяем, подтвердил ли пользователь радиус
        if (distanceFilterEnabled && appliedRadiusKm != null) {
            // Показываем выбранное ограничение в километрах
            mapFilterSummary.textContent = `До ${appliedRadiusKm} км`;
            // Выделяем активный фильтр
            openMapBtn.classList.add("is-active");
        // При выключенном фильтре убираем ограничение из подписи
        } else {
            // Сообщаем об отсутствии ограничения
            mapFilterSummary.textContent = "Радиус не задан";
            // Возвращаем кнопке обычный вид
            openMapBtn.classList.remove("is-active");
        }
    }

    // Считаем мастеров в выбранном круге
    function countInRadius(radiusKm) {
        // Включаем и точки на самой границе
        return mastersData.filter(m => m.distance <= radiusKm).length;
    }

    // Обновляем подсказку перед применением радиуса
    function updateMapHint() {
        // Пропускаем отсутствующую подсказку
        if (!mapModalHint) return;
        // Показываем число подходящих мастеров для текущего ползунка
        mapModalHint.textContent = `В радиусе ${draftRadiusKm} км: ${countInRadius(draftRadiusKm)}`;
    }

    // Подготавливаем карту один раз
    function ensureMap() {
        // Проверяем, есть ли карта и готова ли библиотека
        if (mapInstance || typeof L === "undefined") return false;
        // Открываем карту на выбранных координатах
        mapInstance = L.map("distance-map", { zoomControl: true, attributionControl: true }).setView([userLocation.lat, userLocation.lng], 12);
        // Подключаем фрагменты карты OpenStreetMap
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap" }).addTo(mapInstance);
        // Выделяем отдельный слой под мастеров
        mastersLayer = L.layerGroup().addTo(mapInstance);
        // Показываем точку отсчёта расстояний
        userMarker = L.circleMarker([userLocation.lat, userLocation.lng], { radius: 9, color: "#5b3f8c", weight: 2, fillColor: "#8b6fbf", fillOpacity: 0.95 }).addTo(mapInstance).bindPopup("Вы здесь");
        // Переводим километры в метры для круга поиска
        radiusCircle = L.circle([userLocation.lat, userLocation.lng], { radius: draftRadiusKm * 1000, color: "#8b6fbf", weight: 2, fillColor: "#cbb9e6", fillOpacity: 0.18 }).addTo(mapInstance);
        // Подтверждаем готовность карты
        return true;
    }

    // Перестраиваем метки после изменения радиуса
    function refreshMapMarkers() {
        // Без данных карты пропускаем рисование
        if (!mapInstance || !mastersLayer || typeof L === "undefined") return;
        // Убираем прежние точки мастеров
        mastersLayer.clearLayers();
        // Размещаем каждого мастера на карте
        mastersData.forEach(master => {
            // Проверяем попадание в предварительный радиус
            const inRadius = master.distance <= draftRadiusKm;
            // Различаем цветом точки внутри и снаружи круга
            const marker = L.circleMarker([master.lat, master.lng], { radius: 7, color: inRadius ? "#4a7c59" : "#9a90a8", weight: 2, fillColor: inRadius ? "#6fbf8a" : "#d5cfe0", fillOpacity: inRadius ? 0.95 : 0.55 });
            // При клике показываем сведения о мастере
            marker.bindPopup(`<strong>${master.name || "Мастер"}</strong>${master.specialization || ""}<br/>${master.salon || master.address || master.district || "Ижевск"}<br/>${master.distance.toFixed(1)} км`);
            // Добавляем метку в общий слой
            mastersLayer.addLayer(marker);
        });
        // Перемещаем отметку пользователя
        if (userMarker) userMarker.setLatLng([userLocation.lat, userLocation.lng]);
        // Обновляем центр и размер круга
        if (radiusCircle) { radiusCircle.setLatLng([userLocation.lat, userLocation.lng]); radiusCircle.setRadius(draftRadiusKm * 1000); }
        // Пересчитываем подпись под картой
        updateMapHint();
    }

    // Подбираем масштаб под видимую область
    function fitMapToContent() {
        // Дожидаемся готовности карты
        if (!mapInstance || typeof L === "undefined") return;
        // При ошибке переходим к обработчику catch
        try {
            // При заданном круге показываем его целиком
            if (radiusCircle) { mapInstance.fitBounds(radiusCircle.getBounds().pad(0.15)); return; }
            // Начинаем границы с точки пользователя
            const bounds = L.latLngBounds([[userLocation.lat, userLocation.lng]]);
            // Расширяем область до каждой метки
            mastersData.forEach(m => bounds.extend([m.lat, m.lng]));
            // Оставляем отступы вокруг видимых точек
            if (bounds.isValid()) mapInstance.fitBounds(bounds.pad(0.2));
        // При ошибке оставляем текущий масштаб
        } catch (err) { console.warn("Не удалось подогнать карту", err); }
    }

    // Готовим окно выбора расстояния
    async function openMapModal() {
        // Проверяем наличие окна в разметке
        if (!mapModal) return;
        // Восстанавливаем применённый радиус или начальное значение
        draftRadiusKm = appliedRadiusKm != null ? appliedRadiusKm : Number(mapRadiusSlider?.value || 5);
        // Передвигаем ползунок к выбранному значению
        if (mapRadiusSlider) mapRadiusSlider.value = String(draftRadiusKm);
        // Выводим число рядом с ним
        if (mapRadiusValue) mapRadiusValue.textContent = String(draftRadiusKm);
        // Показываем окно карты
        mapModal.hidden = false;
        // Останавливаем прокрутку каталога под окном
        document.body.style.overflow = "hidden";
        // Пока ждём, показываем сообщение загрузки
        if (mapPlaceholder) { mapPlaceholder.hidden = false; mapPlaceholder.textContent = "Загрузка карты…"; }
        // Ждём библиотеку карты
        const ok = await loadLeaflet();
        // Обрабатываем отсутствие связи с источниками библиотеки
        if (!ok) {
            // Объясняем, почему карта не появилась
            if (mapPlaceholder) { mapPlaceholder.hidden = false; mapPlaceholder.textContent = "Карта недоступна. Радиус всё равно можно выбрать ниже."; }
            // Оставляем доступным подсчёт по радиусу
            updateMapHint();
            // Выходим из обработчика
            return;
        }
        // Создаём карту при первом показе
        ensureMap();
        // Убираем сообщение ожидания
        if (mapPlaceholder) mapPlaceholder.hidden = true;
        // После отрисовки окна уточняем размеры, точки и масштаб
        requestAnimationFrame(() => { mapInstance?.invalidateSize(); refreshMapMarkers(); fitMapToContent(); });
    }

    // Закрываем окно расстояния
    function closeMapModal() {
        // Проверяем, что окно существует
        if (!mapModal) return;
        // Скрываем карту до следующего открытия
        mapModal.hidden = true;
        // Возвращаем прокрутку страницы
        document.body.style.overflow = "";
    }

    // Запрашиваем координаты устройства
    function locateUser() {
        // Сообщаем, если браузер не поддерживает геолокацию
        if (!navigator.geolocation) { alert("Геолокация недоступна в этом браузере"); return; }
        // На время поиска отключаем повторное нажатие
        if (mapLocateBtn) { mapLocateBtn.disabled = true; mapLocateBtn.textContent = "Определяем..."; }
        // Запрашиваем разрешение определить положение
        navigator.geolocation.getCurrentPosition(
            // Обрабатываем полученные координаты
            pos => {
                // Заменяем центр города положением устройства
                userLocation = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                // Заново считаем расстояния от клиента
                recomputeDistances();
                // Перерисовываем метки и радиус
                refreshMapMarkers();
                // Перемещаем центр карты к пользователю
                mapInstance?.setView([userLocation.lat, userLocation.lng], 13);
                // Обновляем выдачу по новым расстояниям
                applyFilters();
                // Возвращаем кнопке обычную подпись
                if (mapLocateBtn) { mapLocateBtn.disabled = false; mapLocateBtn.textContent = "Определить моё местоположение"; }
            },
            // Обрабатываем отказ или тайм-аут геолокации
            () => {
                // Сообщаем, что координаты недоступны
                alert("Не удалось определить местоположение. Используем центр Ижевска.");
                // Разрешаем повторить поиск
                if (mapLocateBtn) { mapLocateBtn.disabled = false; mapLocateBtn.textContent = "Определить моё местоположение"; }
            },
            // Запрашиваем точные координаты с ограничением времени ожидания
            { enableHighAccuracy: true, timeout: 10000 }
        );
    }

    // ==========================================
    // 3. ЗАГРУЗКА ДАННЫХ
    // ==========================================
    // Заполняем каталог анкетами и оценками
    async function loadMasters() {
        // При ошибке переходим к обработчику catch
        try {
            // На время запроса заменяем старую сетку сообщением
            if (mastersGrid) mastersGrid.innerHTML = '<div class="loading-state" style="padding:20px; text-align:center; color:#888;">Загрузка мастеров...</div>';
            // Запрашиваем весь каталог через сервер сайта
            const response = await fetch("/api/masters");
            // Переключаемся на запасной вариант при ошибке HTTP
            if (!response.ok) throw new Error("Ошибка сервера: " + response.status);
            // Читаем ответ со списком мастеров
            const raw = await response.json();
            // Берём дополнения из админки этого браузера
            const adminMetaMap = getAdminMetaMap();
            // Подготавливаем каждую карточку, если сервер прислал массив
            mastersData = (Array.isArray(raw) ? raw : []).map(item => enrichMaster(item, adminMetaMap));
            // Подмешиваем ещё не опубликованные анкеты
            mastersData = mergeLocalMasters(mastersData, adminMetaMap);
            // При сбое рейтинга продолжаем с пустой сводкой
            const summary = await ClearBeautyReviews.getSummary().catch(() => new Map());
            // Добавляем оценки к загруженным карточкам
            mastersData = ClearBeautyReviews.applySummary(mastersData, summary);
            // Показываем каталог с учётом выбранных условий
            applyFilters();
        // Обрабатываем ошибку предыдущей операции
        } catch (error) {
            // Оставляем в консоли причину неполной загрузки
            console.error("Ошибка загрузки мастеров:", error);
            // Читаем доступные дополнения без сервера
            const adminMetaMap = getAdminMetaMap();
            // При сбое загрузки показываем анкеты из браузера. Поэтому каталог может оказаться неполным.
            mastersData = mergeLocalMasters([], adminMetaMap);
            // Пробуем получить оценки отдельно
            const summary = await ClearBeautyReviews.getSummary().catch(() => new Map());
            // Дополняем доступные карточки рейтингами
            mastersData = ClearBeautyReviews.applySummary(mastersData, summary);
            // Если осталась хотя бы одна местная анкета, сообщение об ошибке скрывается
            if (mastersData.length) {
                // Показываем доступную часть каталога
                applyFilters();
                // Выходим из обработчика
                return;
            }
            // При отсутствии любых анкет сообщаем о сбое подключения
            if (mastersGrid) mastersGrid.innerHTML = '<p style="padding:20px; color:red;">Не удалось загрузить мастеров. Проверьте подключение к API.</p>';
        }
    }

    // Объединяем список из базы и анкеты браузера
    function mergeLocalMasters(apiMasters, adminMetaMap = getAdminMetaMap()) {
        // Работаем с копией ответа сервера
        const list = Array.isArray(apiMasters) ? apiMasters.slice() : [];
        // Без локального модуля достаточно серверных карточек
        if (!window.ClearBeautyMasterData) return list;
        // Синхронизированная карточка уже получена из Neon: не показываем её
        // второй раз с local-id, иначе запись может попасть не в ту услугу.
        const localMasters = ClearBeautyMasterData.listLocalMasters()
            // Оставляем только подходящие значения
            .filter(p => !list.some(m => (p.dbId != null && String(m.id) === String(p.dbId))
                // Сверяем также номера аккаунтов владельцев
                || (m.userId != null && String(m.userId) === String(p.userId))))
            // Преобразуем элементы списка для следующего шага
            .map(p => enrichMaster(ClearBeautyMasterData.toCatalogItem(p), adminMetaMap));
        // Запоминаем уже добавленные номера
        const existing = new Set(list.map(m => String(m.id)));
        // Проверяем подготовленные локальные карточки
        localMasters.forEach(m => {
            // Добавляем только отсутствующие в каталоге номера
            if (!existing.has(String(m.id))) list.unshift(m);
        });
        // Возвращаем общий каталог
        return list;
    }

    // ==========================================
    // 4. РЕНДЕРИНГ КАРТОЧЕК
    // ==========================================
    // Определяем категорию по словам специальности
    function getMasterCategory(spec) {
        // Игнорируем регистр букв
        const s = (spec || "").toLowerCase();
        // Распознаём услуги ногтевого сервиса
        if (s.includes("маникюр") || s.includes("педикюр") || s.includes("ногт")) return "manicure";
        // Выделяем парикмахерские услуги
        if (s.includes("стриж") || s.includes("парикмахер") || s.includes("причёс")) return "hair";
        // Относим окрашивание к своей группе
        if (s.includes("окраш") || s.includes("колорист") || s.includes("мелирован") || s.includes("тониров")) return "color";
        // Распознаём оформление бровей
        if (s.includes("бров")) return "brows";
        // Выделяем работу с ресницами
        if (s.includes("ресниц") || s.includes("lash") || s.includes("наращиван")) return "lashes";
        // Учитываем косметологию и уход
        if (s.includes("косметолог") || s.includes("чистк") || s.includes("пилинг") || s.includes("уход")) return "cosmetology";
        // Определяем услуги визажиста
        if (s.includes("визаж") || s.includes("макияж")) return "makeup";
        // Находим массаж по названию
        if (s.includes("массаж")) return "massage";
        // Неизвестную специальность оставляем без категории
        return "";
    }

    // Рисуем отобранные карточки
    function renderMasters(data) {
        // Без сетки пропускаем показ
        if (!mastersGrid) return;
        // Убираем прошлую выдачу
        mastersGrid.innerHTML = "";

        // Проверяем, прошёл ли кто-нибудь фильтры
        if (data.length === 0) {
            // Подсказываем, что условия поиска можно изменить
            mastersGrid.innerHTML = '<p class="empty-results" style="grid-column: 1/-1; text-align:center; padding: 30px; color:#888;">Ничего не найдено. Попробуйте изменить параметры поиска.</p>';
            // Выходим из обработчика
            return;
        }

        // Обрабатываем каждого найденного мастера
        data.forEach(master => {
            // Создаём карточку с актуальным сердечком
            const card = ClearBeautyCards.create(master, favorites.has(String(master.id)));
            // Записываем категорию в атрибут карточки
            card.dataset.category = getMasterCategory(master.specialization);
            // Добавляем карточку в порядок выдачи
            mastersGrid.appendChild(card);
        });

        // Учитываем незавершённые изменения избранного
        updateFavoriteButtons();
    }

    // ==========================================
    // 5. ИЗБРАННОЕ
    // ==========================================
    // Храним номера сохранённых мастеров без повторов
    let favorites = new Set();
    // Отдельно отслеживаем мастеров, для которых идёт запрос
    const busyFavorites = new Set();

    // Сверяем сердечки с аккаунтом
    async function syncFavorites() {
        // При ошибке переходим к обработчику catch
        try {
            // Загружаем набор избранных номеров
            favorites = await ClearBeautyFavorites.getIds();
        // Обрабатываем ошибку предыдущей операции
        } catch (error) {
            // При ошибке сбрасываем старые отметки
            favorites = new Set();
            // Записываем причину сбоя без остановки каталога
            console.warn("Не удалось загрузить избранное:", error.message);
        }
        // Обновляем сердечки на видимых карточках
        updateFavoriteButtons();
    }

    // Приводим все кнопки в соответствие со списком
    function updateFavoriteButtons() {
        // Проверяем все карточки, которые сейчас видны
        document.querySelectorAll(".master-card").forEach(card => {
            // Ищем сердечко внутри текущей карточки
            const button = card.querySelector(".favorite");
            // Пропускаем карточку без кнопки
            if (!button) return;
            // Читаем номер из атрибута карточки
            const id = String(card.dataset.masterId);
            // Закрашиваем сердце при совпадении номера
            ClearBeautyCards.setHeart(button, favorites.has(id));
            // Блокируем только кнопки с активным запросом
            button.disabled = busyFavorites.has(id);
        });
    }

    // Обрабатываем клики по сердцам во всём каталоге
    document.addEventListener("click", async function (event) {
        // Проверяем попадание в кнопку избранного
        const button = event.target.closest(".favorite");
        // Остальные клики оставляем странице
        if (!button) return;
        // Отменяем стандартное действие браузера, чтобы обработать событие на странице
        event.preventDefault();
        // Останавливаем передачу события родительским блокам
        event.stopPropagation();
        // Ищем карточку нажатого сердца
        const card = button.closest(".master-card");
        // Пропускаем кнопку вне карточки
        if (!card) return;
        // Определяем мастера по номеру карточки
        const id = String(card.dataset.masterId);
        // Игнорируем повторное нажатие во время запроса
        if (busyFavorites.has(id)) return;

        // Запоминаем ожидающий ответа номер
        busyFavorites.add(id);
        // Отключаем его кнопку
        updateFavoriteButtons();
        // При ошибке переходим к обработчику catch
        try {
            // Если мастер уже сохранён, выполняем удаление
            if (favorites.has(id)) {
                // Ждём подтверждения удаления
                await ClearBeautyFavorites.remove(id);
                // Снимаем отметку в браузере
                favorites.delete(id);
            // Для пустого сердечка выполняем добавление
            } else {
                // Подтверждаем добавление на сервере
                await ClearBeautyFavorites.add(id);
                // Добавляем номер к отмеченным сердечкам
                favorites.add(id);
            }
        // Обрабатываем ошибку предыдущей операции
        } catch (error) {
            // Предлагаем вход или выводим ошибку
            ClearBeautyFavorites.handleError(error);
        // Выполняем очистку при любом результате запроса
        } finally {
            // Освобождаем номер после завершения запроса
            busyFavorites.delete(id);
            // Возвращаем кнопке подтверждённое состояние
            updateFavoriteButtons();
        }
    });

    // ==========================================
    // 6. ФИЛЬТРЫ
    // ==========================================
    // Начинаем с пустой строки поиска
    let searchText = "";
    // По умолчанию доступны все категории
    let selectedCategory = "";
    // Без выбора оценки нет нижней границы
    let selectedRating = 0;
    // Берём ограничение цены из ползунка
    let maxPrice = priceSlider ? Number(priceSlider.value) || 10000 : 10000;
    // Используем начальную сортировку из списка
    let sortingType = sortingSelect ? sortingSelect.value : "По популярности";

    // Заново вычисляем выдачу после смены условий
    function applyFilters() {
        // Каждый раз фильтруем полный список, чтобы сброс фильтра вернул скрытые карточки.
        let filtered = mastersData.filter(m => {
            // Ищем совпадение в имени, специальности или названии салона
            if (searchText && !(m.name + " " + m.specialization + " " + (m.salon || "")).toLowerCase().includes(searchText)) return false;

            // При выбранной категории проверяем специализацию
            if (selectedCategory) {
                // Подготавливаем текст для поиска по словам
                const spec = (m.specialization || "").toLowerCase();
                // Каждой кнопке сопоставляем варианты названия услуги
                const categories = {
                    // По этим частям слов распознаём категорию "manicure"
                    "manicure": ["маникюр", "педикюр", "ногт"],
                    // По этим частям слов распознаём категорию "hair"
                    "hair": ["стриж", "парикмахер", "причёс"],
                    // По этим частям слов распознаём категорию "color"
                    "color": ["окраш", "колорист", "мелирован", "тониров"],
                    // По этим частям слов распознаём категорию "brows"
                    "brows": ["бров", "бровист"],
                    // По этим частям слов распознаём категорию "lashes"
                    "lashes": ["ресниц", "lash", "наращиван"],
                    // По этим частям слов распознаём категорию "cosmetology"
                    "cosmetology": ["косметолог", "чистк", "пилинг", "уход"],
                    // По этим частям слов распознаём категорию "makeup"
                    "makeup": ["визаж", "макияж"],
                    // По этим частям слов распознаём категорию "massage"
                    "massage": ["массаж"]
                };
                // Получаем слова для активной категории
                const keywords = categories[selectedCategory] || [selectedCategory];
                // Достаточно совпадения хотя бы одного слова
                if (!keywords.some(k => spec.includes(k))) return false;
            }

            // Отбрасываем оценки ниже выбранной границы
            if (selectedRating > 0 && m.rating < selectedRating) return false;
            // Исключаем отдалённых мастеров после подтверждения радиуса
            if (distanceFilterEnabled && appliedRadiusKm != null && m.distance > appliedRadiusKm) return false;
            // Скрываем мастера, если даже самая дешёвая услуга дороже лимита
            if (m.minPrice != null && m.minPrice > maxPrice) return false;

            // Карточка прошла все проверки
            return true;
        });

        // Ставим высокие оценки первыми
        if (sortingType.includes("рейтинг")) { filtered.sort((a, b) => b.rating - a.rating); }
        // Сначала показываем ближайших мастеров
        else if (sortingType.includes("расстояни")) { filtered.sort((a, b) => a.distance - b.distance); }
        // Если цена неизвестна, ставим карточку в конец списка.
        else if (sortingType.includes("цене")) { filtered.sort((a, b) => (a.minPrice ?? 1e9) - (b.minPrice ?? 1e9)); }

        // Заменяем выдачу отсортированными карточками
        renderMasters(filtered);
        // Считаем только видимых мастеров
        updateCounter(filtered.length);
        // Обновляем подпись радиуса
        updateMapFilterSummary();
    }

    // Проверяем наличие поля поиска
    if (searchInput) {
        // Обновляем результаты при вводе каждого символа
        searchInput.addEventListener("input", e => { searchText = e.target.value.trim().toLowerCase(); applyFilters(); });
    }

    // Обрабатываем выбор порога оценки
    ratingButtons.forEach(b => b.addEventListener("click", function () {
        // Убираем выделение предыдущего порога
        ratingButtons.forEach(x => x.classList.remove("selected"));
        // Отмечаем нажатый вариант
        this.classList.add("selected");
        // Убираем пробелы из подписи перед разбором
        const t = this.innerText.replace(/\s/g, "");
        // Преобразуем текст на кнопке в минимальный балл
        selectedRating = t.includes("4.5") ? 4.5 : t.includes("4+") ? 4 : t.includes("5") ? 5 : 0;
        // Применяем выбранную границу рейтинга
        applyFilters();
    }));

    // Проверяем наличие настройки цены
    if (priceSlider) {
        // Меняем предел стоимости и выдачу при движении ползунка
        priceSlider.addEventListener("input", e => { maxPrice = Number(e.target.value); applyFilters(); });
    }

    // Проверяем наличие списка сортировки
    if (sortingSelect) {
        // Переставляем карточки при смене способа сравнения
        sortingSelect.addEventListener("change", e => { sortingType = e.target.value; applyFilters(); });
    }

    // Находим доступный сброс параметров
    if (resetButton) {
        // Возвращаем начальные условия поиска
        resetButton.addEventListener("click", () => location.reload());
    }

    // Фильтр категорий — только сайдбар
    document.addEventListener("click", function (event) {
        // Определяем кнопку категории по месту клика
        const btn = event.target.closest(".category-filter-item");
        // Пропускаем остальные элементы страницы
        if (!btn) return;
        // Отменяем стандартное действие браузера, чтобы обработать событие на странице
        event.preventDefault();
        // Останавливаем передачу события выше
        event.stopPropagation();
        // Читаем название группы из data-category
        const category = btn.dataset.category || "";
        // Убираем выделение остальных категорий
        document.querySelectorAll(".category-filter-item").forEach(b => b.classList.remove("active"));
        // Подсвечиваем текущую группу
        btn.classList.add("active");
        // Сохраняем выбор для последующих изменений цены и рейтинга
        selectedCategory = category;
        // Перестраиваем каталог с учётом категории
        applyFilters();
    });

    // Карта
    document.addEventListener("click", function (event) {
        // Проверяем, нажата ли кнопка выбора расстояния
        const openBtn = event.target.closest("#open-map-filter");
        // Открываем окно и записываем возможный сбой в консоль
        if (openBtn) { event.preventDefault(); event.stopPropagation(); openMapModal().catch(err => console.error("Не удалось открыть карту", err)); return; }
        // Закрываем карту без применения изменений
        if (event.target.closest("[data-close-map]")) { closeMapModal(); return; }
        // Подтверждаем радиус и заново фильтруем каталог
        if (event.target.closest("#map-filter-apply")) { appliedRadiusKm = draftRadiusKm; distanceFilterEnabled = true; applyFilters(); closeMapModal(); return; }
        // Снимаем ограничение и возвращаем ползунок к пяти километрам
        if (event.target.closest("#map-filter-clear")) { appliedRadiusKm = null; distanceFilterEnabled = false; draftRadiusKm = 5; if (mapRadiusSlider) mapRadiusSlider.value = "5"; if (mapRadiusValue) mapRadiusValue.textContent = "5"; refreshMapMarkers(); applyFilters(); closeMapModal(); return; }
        // По нажатию запрашиваем положение клиента
        if (event.target.closest("#map-locate-btn")) { locateUser(); }
    });

    // Разрешаем закрыть окно клавишей Escape
    document.addEventListener("keydown", e => { if (e.key === "Escape" && mapModal && !mapModal.hidden) closeMapModal(); });

    // Проверяем, есть ли ползунок радиуса
    if (mapRadiusSlider) {
        // Следим за предварительным выбором расстояния
        mapRadiusSlider.addEventListener("input", e => {
            // Сохраняем новое число до подтверждения
            draftRadiusKm = Number(e.target.value);
            // Меняем подпись рядом с ползунком
            if (mapRadiusValue) mapRadiusValue.textContent = String(draftRadiusKm);
            // Переводим выбранные километры в метры для карты
            if (radiusCircle) radiusCircle.setRadius(draftRadiusKm * 1000);
            // Меняем цвет точек с учётом нового радиуса
            refreshMapMarkers();
            // Показываем число мастеров внутри круга
            updateMapHint();
        });
    }

    // ==========================================
    // 7. СЧЁТЧИК
    // ==========================================
    // Подбираем окончание для числа результатов
    function updateCounter(count) {
        // Если заголовок отсутствует, счётчик не нужен
        if (!mastersHeading) return;
        // Берём последнюю цифру и две последние для исключений
        const last = count % 10, last2 = count % 100;
        // Используем множественное число по умолчанию
        let word = "мастеров и салонов";
        // Для чисел от 11 до 14 сохраняем общую форму
        if (last2 < 11 || last2 > 14) {
            // Для окончания на единицу ставим единственное число
            if (last === 1) word = "мастер и салон";
            // Для окончаний от двух до четырёх выбираем форму «мастера»
            else if (last >= 2 && last <= 4) word = "мастера и салона";
        }
        // Выводим число вместе с правильно подобранной подписью
        mastersHeading.textContent = `Найдено ${count} ${word}`;
    }

    // ==========================================
    // 8. ПЕРЕХОД НА ПРОФИЛЬ МАСТЕРА
    // ==========================================
    // Открываем анкету по нажатию на карточку
    document.addEventListener("click", function (event) {
        // Отдельно обрабатываем нажатие на сердце
        if (event.target.closest(".favorite")) return;
        // Игнорируем действия внутри карты
        if (event.target.closest(".map-modal")) return;
        // Определяем карточку даже по клику на её фото
        const card = event.target.closest(".master-card");
        // За пределами карточки переход не нужен
        if (!card) return;
        // Передаём номер мастера странице анкеты
        ClearBeautyCards.openMaster(card.dataset.masterId);
    });

    // ==========================================
    // 9. СТАРТ
    // ==========================================
    // Показываем состояние фильтра до загрузки
    updateMapFilterSummary();
    // Параллельно запрашиваем каталог и избранное
    await Promise.all([loadMasters(), syncFavorites()]);

    // При возврате со страницы мастера обновляем оценки и состояние сердечек.
    let refreshing = false;
    // Уточняем оценки и избранное после посещения анкеты
    async function refreshCards() {
        // Ждём завершения предыдущего обновления и изменений сердечек
        if (refreshing || busyFavorites.size || document.visibilityState !== "visible") return;
        // Отмечаем начало обновления
        refreshing = true;
        // При ошибке переходим к обработчику catch
        try {
            // Перечитываем номера избранных мастеров
            await syncFavorites();
            // Получаем свежие оценки каталога
            const summary = await ClearBeautyReviews.getSummary();
            // Заменяем прежние оценки в памяти
            mastersData = ClearBeautyReviews.applySummary(mastersData, summary);
            // Сохраняем выбранные фильтры при обновлении карточек
            if (mastersData.length) applyFilters();
        // Обрабатываем ошибку предыдущей операции
        } catch (error) {
            // Выводим причину сбоя в консоль
            console.warn("Не удалось обновить рейтинг:", error.message);
        // Выполняем очистку при любом результате запроса
        } finally {
            // Снимаем блокировку обновления
            refreshing = false;
        }
    }
    // При возврате на вкладку проверяем изменения
    document.addEventListener("visibilitychange", refreshCards);
    // Отслеживаем возврат через историю браузера
    window.addEventListener("pageshow", event => {
        // Обновляем страницу, восстановленную браузером из памяти
        if (event.persisted) refreshCards();
    });
});