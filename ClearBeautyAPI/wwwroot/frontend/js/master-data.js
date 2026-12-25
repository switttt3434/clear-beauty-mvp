window.ClearBeautyMasterData = (function () {
    const KEY = "clearBeautyMasterProfiles";
    const BOOKINGS_KEY = "clearBeautyMasterBookings";

    function readJson(key, fallback) {
        try {
            const raw = JSON.parse(localStorage.getItem(key) || "null");
            return raw == null ? fallback : raw;
        } catch {
            return fallback;
        }
    }

    function writeJson(key, value) {
        localStorage.setItem(key, JSON.stringify(value));
    }

    function readAll() {
        const raw = readJson(KEY, {});
        return raw && typeof raw === "object" ? raw : {};
    }

    function writeAll(map) {
        writeJson(KEY, map);
    }

    function readBookingsMap() {
        const raw = readJson(BOOKINGS_KEY, {});
        return raw && typeof raw === "object" ? raw : {};
    }

    function writeBookingsMap(map) {
        writeJson(BOOKINGS_KEY, map);
    }

    function localId(userId) {
        return "local-" + String(userId);
    }

    function emptyProfile(user) {
        // Если у мастера ещё нет анкеты, подставляем имя из аккаунта.
        const name = [user.firstName, user.lastName].filter(Boolean).join(" ").trim() || "Мастер";
        return {
            id: localId(user.id),
            userId: user.id,
            name,
            imageUrl: "",
            specialization: "",
            description: "",
            experience: "",
            address: "",
            salon: "",
            district: "",
            services: [],
            portfolio: [],
            reviews: [],
            rating: 5,
            reviewsCount: 0,
            onlineBooking: true,
            lat: 55.75,
            lng: 37.62
        };
    }

    function getByUserId(userId) {
        if (userId == null) return null;
        const map = readAll();
        return map[String(userId)] || null;
    }

    function getById(id) {
        if (id == null) return null;
        const key = String(id);
        const map = readAll();
        if (map[key]) return map[key];
        const values = Object.values(map);
        return values.find(p => String(p.id) === key) || null;
    }

    function resolveUserIdFromMasterId(masterId) {
        const profile = getById(masterId);
        return profile ? profile.userId : null;
    }

    function getCurrent() {
        if (!window.ClearBeautyAuth) return null;
        const user = ClearBeautyAuth.getCurrentUser();
        if (!user || user.role !== "master") return null;
        return getByUserId(user.id) || ensureForUser(user);
    }

    function ensureForUser(user) {
        if (!user) return null;
        const map = readAll();
        const uid = String(user.id);
        if (!map[uid]) {
            map[uid] = emptyProfile(user);
            writeAll(map);
        }
        return map[uid];
    }

    // Сохраняем анкету в браузере. Отправкой на сервер занимается кабинет мастера.
    function save(profile) {
        if (!profile || profile.userId == null) throw new Error("Нет профиля мастера");
        const map = readAll();
        const uid = String(profile.userId);
        map[uid] = {
            ...emptyProfile({ id: profile.userId, firstName: profile.name }),
            ...profile,
            id: localId(profile.userId),
            userId: profile.userId,
            services: Array.isArray(profile.services) ? profile.services : [],
            portfolio: Array.isArray(profile.portfolio) ? profile.portfolio : [],
            reviews: Array.isArray(profile.reviews) ? profile.reviews : []
        };
        writeAll(map);
        return map[uid];
    }

    function listLocalMasters() {
        return Object.values(readAll()).filter(p => p && p.id && p.name);
    }

    function toCatalogItem(profile) {
        return {
            id: profile.id,
            name: profile.name,
            specialization: profile.specialization || "Бьюти-мастер",
            description: profile.description || "",
            experience: profile.experience || "",
            address: profile.address || "",
            salon: profile.salon || "",
            district: profile.district || "",
            imageUrl: profile.imageUrl || "",
            services: profile.services || [],
            portfolio: (profile.portfolio || []).map(p => (typeof p === "string" ? p : p.imageUrl)).filter(Boolean),
            reviews: profile.reviews || [],
            rating: profile.rating == null ? 5 : profile.rating,
            reviewsCount: (profile.reviews || []).length,
            onlineBooking: profile.onlineBooking !== false,
            lat: profile.lat || 55.75,
            lng: profile.lng || 37.62,
            isLocalMaster: true,
            userId: profile.userId
        };
    }

    function getBookingsForUser(userId) {
        if (userId == null) return [];
        const list = readBookingsMap()[String(userId)];
        // Сортируем копию списка, чтобы сначала показать новые заявки.
        return Array.isArray(list) ? list.slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))) : [];
    }

    function getBookingsForCurrentMaster() {
        if (!window.ClearBeautyAuth) return [];
        const user = ClearBeautyAuth.getCurrentUser();
        if (!user || user.role !== "master") return [];
        return getBookingsForUser(user.id);
    }

    function getUnreadCount(userId) {
        // Для счётчика берём только заявки, которые мастер ещё не открыл.
        return getBookingsForUser(userId).filter(b => !b.read).length;
    }

    function addBooking(masterId, payload) {
        const profile = getById(masterId);
        if (!profile) throw new Error("Мастер не найден");

        const service = (profile.services || []).find(s => String(s.id) === String(payload.serviceId));
        const booking = {
            id: Date.now(),
            masterId: profile.id,
            masterUserId: profile.userId,
            serviceId: payload.serviceId,
            serviceName: service ? service.name : (payload.serviceName || "Услуга"),
            servicePrice: service ? service.price : null,
            clientName: String(payload.clientName || "").trim(),
            clientPhone: String(payload.clientPhone || "").trim(),
            bookingDate: payload.bookingDate,
            createdAt: new Date().toISOString(),
            read: false
        };

        const map = readBookingsMap();
        const uid = String(profile.userId);
        const list = Array.isArray(map[uid]) ? map[uid] : [];
        list.unshift(booking);
        map[uid] = list;
        writeBookingsMap(map);
        return booking;
    }

    function markBookingRead(userId, bookingId) {
        const map = readBookingsMap();
        const uid = String(userId);
        const list = Array.isArray(map[uid]) ? map[uid] : [];
        map[uid] = list.map(b => String(b.id) === String(bookingId) ? { ...b, read: true } : b);
        writeBookingsMap(map);
    }

    function markAllBookingsRead(userId) {
        const map = readBookingsMap();
        const uid = String(userId);
        const list = Array.isArray(map[uid]) ? map[uid] : [];
        map[uid] = list.map(b => ({ ...b, read: true }));
        writeBookingsMap(map);
    }

    function readImageFile(file, maxWidth) {
        return new Promise((resolve, reject) => {
            if (!file || !file.type.startsWith("image/")) {
                reject(new Error("Выберите изображение"));
                return;
            }
            const reader = new FileReader();
            reader.onerror = () => reject(new Error("Не удалось прочитать файл"));
            reader.onload = () => {
                const img = new Image();
                img.onerror = () => reject(new Error("Некорректное изображение"));
                img.onload = () => {
                    const limit = maxWidth || 900;
                    const scale = Math.min(1, limit / img.width);
                    const w = Math.max(1, Math.round(img.width * scale));
                    const h = Math.max(1, Math.round(img.height * scale));
                    const canvas = document.createElement("canvas");
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext("2d");
                    ctx.drawImage(img, 0, 0, w, h);
                    resolve(canvas.toDataURL("image/jpeg", 0.82));
                };
                img.src = reader.result;
            };
            reader.readAsDataURL(file);
        });
    }

    return {
        localId,
        getById,
        getByUserId,
        resolveUserIdFromMasterId,
        getCurrent,
        ensureForUser,
        save,
        listLocalMasters,
        toCatalogItem,
        addBooking,
        getBookingsForUser,
        getBookingsForCurrentMaster,
        getUnreadCount,
        markBookingRead,
        markAllBookingsRead,
        readImageFile
    };
})();
