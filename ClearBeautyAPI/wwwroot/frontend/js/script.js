document.addEventListener("DOMContentLoaded", async function () {
    // ==========================================
    // 1. ЭЛЕМЕНТЫ СТРАНИЦЫ
    // ==========================================
    const searchInput = document.querySelector(".header-search input");
    const mastersGrid = document.getElementById("masters-grid") || document.querySelector(".masters-grid");
    const priceSlider = document.querySelector(".filters input.price-range");
    const ratingButtons = document.querySelectorAll(".rating-option");
    const sortingSelect = document.querySelector(".sorting select");
    const resetButton = document.querySelector(".reset-filters");
    const mastersHeading = document.querySelector(".masters-heading h2");

    const openMapBtn = document.getElementById("open-map-filter");
    const mapFilterSummary = document.getElementById("map-filter-summary");
    const mapModal = document.getElementById("map-filter-modal");
    const mapRadiusSlider = document.getElementById("map-radius-slider");
    const mapRadiusValue = document.getElementById("map-radius-value");
    const mapLocateBtn = document.getElementById("map-locate-btn");
    const mapFilterApply = document.getElementById("map-filter-apply");
    const mapFilterClear = document.getElementById("map-filter-clear");
    const mapModalHint = document.getElementById("map-modal-hint");

    // ==========================================
    // 2. ГЕО / КАРТА
    // ==========================================
    const CITY_CENTER = { lat: 56.852744, lng: 53.211463 };
    const DISTRICT_COORDS = {
        "центр": { lat: 56.8498, lng: 53.2045 },
        "центральный": { lat: 56.8498, lng: 53.2045 },
        "ленинский": { lat: 56.8412, lng: 53.1804 },
        "октябрьский": { lat: 56.8705, lng: 53.2268 },
        "первомайский": { lat: 56.8356, lng: 53.2471 },
        "устиновский": { lat: 56.8709, lng: 53.2915 },
        "индустриальный": { lat: 56.8624, lng: 53.1702 }
    };

    let mastersData = [];
    let userLocation = { ...CITY_CENTER };
    let draftRadiusKm = 5;
    let appliedRadiusKm = null;
    let distanceFilterEnabled = false;

    let mapInstance = null;
    let userMarker = null;
    let radiusCircle = null;
    let mastersLayer = null;
    let leafletLoading = null;
    const mapPlaceholder = document.getElementById("distance-map-placeholder");

    const LEAFLET_SOURCES = [
        { css: "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css", js: "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js" },
        { css: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css", js: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js" },
        { css: "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css", js: "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" }
    ];

    function loadStylesheet(href) {
        return new Promise((resolve, reject) => {
            if (document.querySelector(`link[data-leaflet-css="${href}"]`)) { resolve(); return; }
            const link = document.createElement("link");
            link.rel = "stylesheet";
            link.href = href;
            link.dataset.leafletCss = href;
            link.onload = () => resolve();
            link.onerror = () => reject(new Error("CSS " + href));
            document.head.appendChild(link);
        });
    }

    function loadScript(src) {
        return new Promise((resolve, reject) => {
            if (typeof L !== "undefined") { resolve(); return; }
            const existing = document.querySelector(`script[data-leaflet-js="${src}"]`);
            if (existing) {
                existing.addEventListener("load", () => resolve());
                existing.addEventListener("error", () => reject(new Error("JS " + src)));
                return;
            }
            const script = document.createElement("script");
            script.src = src;
            script.async = true;
            script.dataset.leafletJs = src;
            script.onload = () => resolve();
            script.onerror = () => reject(new Error("JS " + src));
            document.head.appendChild(script);
        });
    }

    async function loadLeaflet() {
        if (typeof L !== "undefined") return true;
        if (leafletLoading) return leafletLoading;
        leafletLoading = (async () => {
            let lastError = null;
            for (const source of LEAFLET_SOURCES) {
                try {
                    await loadStylesheet(source.css);
                    await loadScript(source.js);
                    if (typeof L !== "undefined") return true;
                } catch (err) { lastError = err; }
            }
            console.error("Не удалось загрузить Leaflet", lastError);
            return false;
        })();
        return leafletLoading;
    }

    function haversineKm(a, b) {
        const toRad = deg => (deg * Math.PI) / 180;
        const R = 6371;
        const dLat = toRad(b.lat - a.lat);
        const dLng = toRad(b.lng - a.lng);
        const lat1 = toRad(a.lat);
        const lat2 = toRad(b.lat);
        const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
        return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
    }

    function idSeed(id) {
        const n = Number(id);
        if (Number.isFinite(n) && !String(id).startsWith("local-")) return Math.abs(n);
        const s = String(id || "");
        let h = 0;
        for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
        return h || 1;
    }

    function coordsForMaster(master) {
        if (master.isLocalMaster && master.lat != null && master.lng != null) {
            return { lat: Number(master.lat), lng: Number(master.lng) };
        }
        const districtKey = String(master.district || "").toLowerCase().trim();
        // Точка примерная: сдвигаем её от центра района по номеру мастера, чтобы метки не совпадали.
        const base = DISTRICT_COORDS[districtKey] || CITY_CENTER;
        const id = idSeed(master.id);
        const angle = ((id * 47) % 360) * (Math.PI / 180);
        const radius = 0.004 + ((id * 13) % 7) * 0.0012;
        return { lat: base.lat + Math.cos(angle) * radius, lng: base.lng + Math.sin(angle) * radius };
    }

    const ADMIN_META_KEY = "clearBeautyAdminMasters";
    function getAdminMetaMap() {
        try {
            const raw = JSON.parse(localStorage.getItem(ADMIN_META_KEY) || "{}");
            return raw && typeof raw === "object" ? raw : {};
        } catch { return {}; }
    }

    function enrichMaster(raw, adminMetaMap = getAdminMetaMap()) {
        const id = raw.id ?? raw.Id;
        const meta = adminMetaMap[id] || adminMetaMap[String(id)] || {};
        const coords = coordsForMaster({ ...raw, district: raw.district ?? raw.District ?? meta.district, id });
        const distance = haversineKm(userLocation, coords);
        const minPrice = ClearBeautyCards.minPrice(raw);
        const ratingFromMeta = meta.rating != null ? Number(meta.rating) : null;
        const ratingFromApi = raw.rating != null ? Number(raw.rating) : null;

        const seed = idSeed(id);
        const rawImage = raw.imageUrl || meta.imageUrl || "";
        const resolvedImage = raw.isLocalMaster && rawImage
            ? rawImage
            : (window.ClearBeautyImages
                ? ClearBeautyImages.resolveMasterPhoto({
                    id,
                    name: raw.name ?? raw.Name ?? meta.name,
                    imageUrl: rawImage
                })
                : rawImage);

        return {
            ...raw, id,
            isLocalMaster: !!raw.isLocalMaster,
            name: raw.name ?? raw.Name ?? meta.name,
            specialization: raw.specialization ?? raw.Specialization ?? meta.specialization ?? meta.category,
            district: raw.district ?? raw.District ?? meta.district ?? "",
            address: raw.address ?? raw.Address ?? meta.address ?? "",
            lat: coords.lat, lng: coords.lng, distance,
            rating: ratingFromApi ?? ratingFromMeta ?? null,
            reviewsCount: raw.reviewsCount ?? 0,
            salon: raw.salon || raw.address || raw.Address || meta.address || raw.district || raw.District || meta.district || "",
            imageUrl: resolvedImage || (window.ClearBeautyImages ? ClearBeautyImages.masterPhoto(seed, raw.name) : "images/masters/master-01.jpg"),
            onlineBooking: meta.online != null ? Boolean(meta.online) : (raw.onlineBooking !== false),
            homeVisit: meta.home != null ? Boolean(meta.home) : Boolean(raw.homeVisit),
            openNow: meta.workingNow != null ? Boolean(meta.workingNow) : (raw.openNow !== false),
            minPrice
        };
    }

    function recomputeDistances() {
        mastersData = mastersData.map(m => ({ ...m, distance: haversineKm(userLocation, { lat: m.lat, lng: m.lng }) }));
    }

    function updateMapFilterSummary() {
        if (!mapFilterSummary || !openMapBtn) return;
        if (distanceFilterEnabled && appliedRadiusKm != null) {
            mapFilterSummary.textContent = `До ${appliedRadiusKm} км`;
            openMapBtn.classList.add("is-active");
        } else {
            mapFilterSummary.textContent = "Радиус не задан";
            openMapBtn.classList.remove("is-active");
        }
    }

    function countInRadius(radiusKm) {
        return mastersData.filter(m => m.distance <= radiusKm).length;
    }

    function updateMapHint() {
        if (!mapModalHint) return;
        mapModalHint.textContent = `В радиусе ${draftRadiusKm} км: ${countInRadius(draftRadiusKm)}`;
    }

    function ensureMap() {
        if (mapInstance || typeof L === "undefined") return false;
        mapInstance = L.map("distance-map", { zoomControl: true, attributionControl: true }).setView([userLocation.lat, userLocation.lng], 12);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap" }).addTo(mapInstance);
        mastersLayer = L.layerGroup().addTo(mapInstance);
        userMarker = L.circleMarker([userLocation.lat, userLocation.lng], { radius: 9, color: "#5b3f8c", weight: 2, fillColor: "#8b6fbf", fillOpacity: 0.95 }).addTo(mapInstance).bindPopup("Вы здесь");
        radiusCircle = L.circle([userLocation.lat, userLocation.lng], { radius: draftRadiusKm * 1000, color: "#8b6fbf", weight: 2, fillColor: "#cbb9e6", fillOpacity: 0.18 }).addTo(mapInstance);
        return true;
    }

    function refreshMapMarkers() {
        if (!mapInstance || !mastersLayer || typeof L === "undefined") return;
        mastersLayer.clearLayers();
        mastersData.forEach(master => {
            const inRadius = master.distance <= draftRadiusKm;
            const marker = L.circleMarker([master.lat, master.lng], { radius: 7, color: inRadius ? "#4a7c59" : "#9a90a8", weight: 2, fillColor: inRadius ? "#6fbf8a" : "#d5cfe0", fillOpacity: inRadius ? 0.95 : 0.55 });
            marker.bindPopup(`<strong>${master.name || "Мастер"}</strong>${master.specialization || ""}<br/>${master.salon || master.address || master.district || "Ижевск"}<br/>${master.distance.toFixed(1)} км`);
            mastersLayer.addLayer(marker);
        });
        if (userMarker) userMarker.setLatLng([userLocation.lat, userLocation.lng]);
        if (radiusCircle) { radiusCircle.setLatLng([userLocation.lat, userLocation.lng]); radiusCircle.setRadius(draftRadiusKm * 1000); }
        updateMapHint();
    }

    function fitMapToContent() {
        if (!mapInstance || typeof L === "undefined") return;
        try {
            if (radiusCircle) { mapInstance.fitBounds(radiusCircle.getBounds().pad(0.15)); return; }
            const bounds = L.latLngBounds([[userLocation.lat, userLocation.lng]]);
            mastersData.forEach(m => bounds.extend([m.lat, m.lng]));
            if (bounds.isValid()) mapInstance.fitBounds(bounds.pad(0.2));
        } catch (err) { console.warn("Не удалось подогнать карту", err); }
    }

    async function openMapModal() {
        if (!mapModal) return;
        draftRadiusKm = appliedRadiusKm != null ? appliedRadiusKm : Number(mapRadiusSlider?.value || 5);
        if (mapRadiusSlider) mapRadiusSlider.value = String(draftRadiusKm);
        if (mapRadiusValue) mapRadiusValue.textContent = String(draftRadiusKm);
        mapModal.hidden = false;
        document.body.style.overflow = "hidden";
        if (mapPlaceholder) { mapPlaceholder.hidden = false; mapPlaceholder.textContent = "Загрузка карты…"; }
        const ok = await loadLeaflet();
        if (!ok) {
            if (mapPlaceholder) { mapPlaceholder.hidden = false; mapPlaceholder.textContent = "Карта недоступна. Радиус всё равно можно выбрать ниже."; }
            updateMapHint();
            return;
        }
        ensureMap();
        if (mapPlaceholder) mapPlaceholder.hidden = true;
        requestAnimationFrame(() => { mapInstance?.invalidateSize(); refreshMapMarkers(); fitMapToContent(); });
    }

    function closeMapModal() {
        if (!mapModal) return;
        mapModal.hidden = true;
        document.body.style.overflow = "";
    }

    function locateUser() {
        if (!navigator.geolocation) { alert("Геолокация недоступна в этом браузере"); return; }
        if (mapLocateBtn) { mapLocateBtn.disabled = true; mapLocateBtn.textContent = "Определяем..."; }
        navigator.geolocation.getCurrentPosition(
            pos => {
                userLocation = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                recomputeDistances();
                refreshMapMarkers();
                mapInstance?.setView([userLocation.lat, userLocation.lng], 13);
                applyFilters();
                if (mapLocateBtn) { mapLocateBtn.disabled = false; mapLocateBtn.textContent = "Определить моё местоположение"; }
            },
            () => {
                alert("Не удалось определить местоположение. Используем центр Ижевска.");
                if (mapLocateBtn) { mapLocateBtn.disabled = false; mapLocateBtn.textContent = "Определить моё местоположение"; }
            },
            { enableHighAccuracy: true, timeout: 10000 }
        );
    }

    // ==========================================
    // 3. ЗАГРУЗКА ДАННЫХ
    // ==========================================
    async function loadMasters() {
        try {
            if (mastersGrid) mastersGrid.innerHTML = '<div class="loading-state" style="padding:20px; text-align:center; color:#888;">Загрузка мастеров...</div>';
            const response = await fetch("/api/masters");
            if (!response.ok) throw new Error("Ошибка сервера: " + response.status);
            const raw = await response.json();
            const adminMetaMap = getAdminMetaMap();
            mastersData = (Array.isArray(raw) ? raw : []).map(item => enrichMaster(item, adminMetaMap));
            mastersData = mergeLocalMasters(mastersData, adminMetaMap);
            const summary = await ClearBeautyReviews.getSummary().catch(() => new Map());
            mastersData = ClearBeautyReviews.applySummary(mastersData, summary);
            applyFilters();
        } catch (error) {
            console.error("Ошибка загрузки мастеров:", error);
            const adminMetaMap = getAdminMetaMap();
            // При сбое загрузки показываем анкеты из браузера. Поэтому каталог может оказаться неполным.
            mastersData = mergeLocalMasters([], adminMetaMap);
            const summary = await ClearBeautyReviews.getSummary().catch(() => new Map());
            mastersData = ClearBeautyReviews.applySummary(mastersData, summary);
            if (mastersData.length) {
                applyFilters();
                return;
            }
            if (mastersGrid) mastersGrid.innerHTML = '<p style="padding:20px; color:red;">Не удалось загрузить мастеров. Проверьте подключение к API.</p>';
        }
    }

    function mergeLocalMasters(apiMasters, adminMetaMap = getAdminMetaMap()) {
        const list = Array.isArray(apiMasters) ? apiMasters.slice() : [];
        if (!window.ClearBeautyMasterData) return list;
        // Синхронизированная карточка уже получена из Neon: не показываем её
        // второй раз с local-id, иначе запись может попасть не в ту услугу.
        const localMasters = ClearBeautyMasterData.listLocalMasters()
            .filter(p => !list.some(m => (p.dbId != null && String(m.id) === String(p.dbId))
                || (m.userId != null && String(m.userId) === String(p.userId))))
            .map(p => enrichMaster(ClearBeautyMasterData.toCatalogItem(p), adminMetaMap));
        const existing = new Set(list.map(m => String(m.id)));
        localMasters.forEach(m => {
            if (!existing.has(String(m.id))) list.unshift(m);
        });
        return list;
    }

    // ==========================================
    // 4. РЕНДЕРИНГ КАРТОЧЕК
    // ==========================================
    function getMasterCategory(spec) {
        const s = (spec || "").toLowerCase();
        if (s.includes("маникюр") || s.includes("педикюр") || s.includes("ногт")) return "manicure";
        if (s.includes("стриж") || s.includes("парикмахер") || s.includes("причёс")) return "hair";
        if (s.includes("окраш") || s.includes("колорист") || s.includes("мелирован") || s.includes("тониров")) return "color";
        if (s.includes("бров")) return "brows";
        if (s.includes("ресниц") || s.includes("lash") || s.includes("наращиван")) return "lashes";
        if (s.includes("косметолог") || s.includes("чистк") || s.includes("пилинг") || s.includes("уход")) return "cosmetology";
        if (s.includes("визаж") || s.includes("макияж")) return "makeup";
        if (s.includes("массаж")) return "massage";
        return "";
    }

    function renderMasters(data) {
        if (!mastersGrid) return;
        mastersGrid.innerHTML = "";

        if (data.length === 0) {
            mastersGrid.innerHTML = '<p class="empty-results" style="grid-column: 1/-1; text-align:center; padding: 30px; color:#888;">Ничего не найдено. Попробуйте изменить параметры поиска.</p>';
            return;
        }

        data.forEach(master => {
            const card = ClearBeautyCards.create(master, favorites.has(String(master.id)));
            card.dataset.category = getMasterCategory(master.specialization);
            mastersGrid.appendChild(card);
        });

        updateFavoriteButtons();
    }

    // ==========================================
    // 5. ИЗБРАННОЕ
    // ==========================================
    let favorites = new Set();
    const busyFavorites = new Set();

    async function syncFavorites() {
        try {
            favorites = await ClearBeautyFavorites.getIds();
        } catch (error) {
            favorites = new Set();
            console.warn("Не удалось загрузить избранное:", error.message);
        }
        updateFavoriteButtons();
    }

    function updateFavoriteButtons() {
        document.querySelectorAll(".master-card").forEach(card => {
            const button = card.querySelector(".favorite");
            if (!button) return;
            const id = String(card.dataset.masterId);
            ClearBeautyCards.setHeart(button, favorites.has(id));
            button.disabled = busyFavorites.has(id);
        });
    }

    document.addEventListener("click", async function (event) {
        const button = event.target.closest(".favorite");
        if (!button) return;
        event.preventDefault();
        event.stopPropagation();
        const card = button.closest(".master-card");
        if (!card) return;
        const id = String(card.dataset.masterId);
        if (busyFavorites.has(id)) return;

        busyFavorites.add(id);
        updateFavoriteButtons();
        try {
            if (favorites.has(id)) {
                await ClearBeautyFavorites.remove(id);
                favorites.delete(id);
            } else {
                await ClearBeautyFavorites.add(id);
                favorites.add(id);
            }
        } catch (error) {
            ClearBeautyFavorites.handleError(error);
        } finally {
            busyFavorites.delete(id);
            updateFavoriteButtons();
        }
    });

    // ==========================================
    // 6. ФИЛЬТРЫ
    // ==========================================
    let searchText = "";
    let selectedCategory = "";
    let selectedRating = 0;
    let maxPrice = priceSlider ? Number(priceSlider.value) || 10000 : 10000;
    let sortingType = sortingSelect ? sortingSelect.value : "По популярности";

    function applyFilters() {
        // Каждый раз фильтруем полный список, чтобы сброс фильтра вернул скрытые карточки.
        let filtered = mastersData.filter(m => {
            if (searchText && !(m.name + " " + m.specialization + " " + (m.salon || "")).toLowerCase().includes(searchText)) return false;

            if (selectedCategory) {
                const spec = (m.specialization || "").toLowerCase();
                const categories = {
                    "manicure": ["маникюр", "педикюр", "ногт"],
                    "hair": ["стриж", "парикмахер", "причёс"],
                    "color": ["окраш", "колорист", "мелирован", "тониров"],
                    "brows": ["бров", "бровист"],
                    "lashes": ["ресниц", "lash", "наращиван"],
                    "cosmetology": ["косметолог", "чистк", "пилинг", "уход"],
                    "makeup": ["визаж", "макияж"],
                    "massage": ["массаж"]
                };
                const keywords = categories[selectedCategory] || [selectedCategory];
                if (!keywords.some(k => spec.includes(k))) return false;
            }

            if (selectedRating > 0 && m.rating < selectedRating) return false;
            if (distanceFilterEnabled && appliedRadiusKm != null && m.distance > appliedRadiusKm) return false;
            if (m.minPrice != null && m.minPrice > maxPrice) return false;

            return true;
        });

        if (sortingType.includes("рейтинг")) { filtered.sort((a, b) => b.rating - a.rating); }
        else if (sortingType.includes("расстояни")) { filtered.sort((a, b) => a.distance - b.distance); }
        // Если цена неизвестна, ставим карточку в конец списка.
        else if (sortingType.includes("цене")) { filtered.sort((a, b) => (a.minPrice ?? 1e9) - (b.minPrice ?? 1e9)); }

        renderMasters(filtered);
        updateCounter(filtered.length);
        updateMapFilterSummary();
    }

    if (searchInput) {
        searchInput.addEventListener("input", e => { searchText = e.target.value.trim().toLowerCase(); applyFilters(); });
    }

    ratingButtons.forEach(b => b.addEventListener("click", function () {
        ratingButtons.forEach(x => x.classList.remove("selected"));
        this.classList.add("selected");
        const t = this.innerText.replace(/\s/g, "");
        selectedRating = t.includes("4.5") ? 4.5 : t.includes("4+") ? 4 : t.includes("5") ? 5 : 0;
        applyFilters();
    }));

    if (priceSlider) {
        priceSlider.addEventListener("input", e => { maxPrice = Number(e.target.value); applyFilters(); });
    }

    if (sortingSelect) {
        sortingSelect.addEventListener("change", e => { sortingType = e.target.value; applyFilters(); });
    }

    if (resetButton) {
        resetButton.addEventListener("click", () => location.reload());
    }

    // Фильтр категорий — только сайдбар
    document.addEventListener("click", function (event) {
        const btn = event.target.closest(".category-filter-item");
        if (!btn) return;
        event.preventDefault();
        event.stopPropagation();
        const category = btn.dataset.category || "";
        document.querySelectorAll(".category-filter-item").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        selectedCategory = category;
        applyFilters();
    });

    // Карта
    document.addEventListener("click", function (event) {
        const openBtn = event.target.closest("#open-map-filter");
        if (openBtn) { event.preventDefault(); event.stopPropagation(); openMapModal().catch(err => console.error("Не удалось открыть карту", err)); return; }
        if (event.target.closest("[data-close-map]")) { closeMapModal(); return; }
        if (event.target.closest("#map-filter-apply")) { appliedRadiusKm = draftRadiusKm; distanceFilterEnabled = true; applyFilters(); closeMapModal(); return; }
        if (event.target.closest("#map-filter-clear")) { appliedRadiusKm = null; distanceFilterEnabled = false; draftRadiusKm = 5; if (mapRadiusSlider) mapRadiusSlider.value = "5"; if (mapRadiusValue) mapRadiusValue.textContent = "5"; refreshMapMarkers(); applyFilters(); closeMapModal(); return; }
        if (event.target.closest("#map-locate-btn")) { locateUser(); }
    });

    document.addEventListener("keydown", e => { if (e.key === "Escape" && mapModal && !mapModal.hidden) closeMapModal(); });

    if (mapRadiusSlider) {
        mapRadiusSlider.addEventListener("input", e => {
            draftRadiusKm = Number(e.target.value);
            if (mapRadiusValue) mapRadiusValue.textContent = String(draftRadiusKm);
            if (radiusCircle) radiusCircle.setRadius(draftRadiusKm * 1000);
            refreshMapMarkers();
            updateMapHint();
        });
    }

    // ==========================================
    // 7. СЧЁТЧИК
    // ==========================================
    function updateCounter(count) {
        if (!mastersHeading) return;
        const last = count % 10, last2 = count % 100;
        let word = "мастеров и салонов";
        if (last2 < 11 || last2 > 14) {
            if (last === 1) word = "мастер и салон";
            else if (last >= 2 && last <= 4) word = "мастера и салона";
        }
        mastersHeading.textContent = `Найдено ${count} ${word}`;
    }

    // ==========================================
    // 8. ПЕРЕХОД НА ПРОФИЛЬ МАСТЕРА
    // ==========================================
    document.addEventListener("click", function (event) {
        if (event.target.closest(".favorite")) return;
        if (event.target.closest(".map-modal")) return;
        const card = event.target.closest(".master-card");
        if (!card) return;
        ClearBeautyCards.openMaster(card.dataset.masterId);
    });

    // ==========================================
    // 9. СТАРТ
    // ==========================================
    updateMapFilterSummary();
    await Promise.all([loadMasters(), syncFavorites()]);

    // При возврате со страницы мастера обновляем оценки и состояние сердечек.
    let refreshing = false;
    async function refreshCards() {
        if (refreshing || busyFavorites.size || document.visibilityState !== "visible") return;
        refreshing = true;
        try {
            await syncFavorites();
            const summary = await ClearBeautyReviews.getSummary();
            mastersData = ClearBeautyReviews.applySummary(mastersData, summary);
            if (mastersData.length) applyFilters();
        } catch (error) {
            console.warn("Не удалось обновить рейтинг:", error.message);
        } finally {
            refreshing = false;
        }
    }
    document.addEventListener("visibilitychange", refreshCards);
    window.addEventListener("pageshow", event => {
        if (event.persisted) refreshCards();
    });
});