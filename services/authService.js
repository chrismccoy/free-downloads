const crypto = require('crypto');

const safeEqual = (a, b) => {
    const ha = crypto.createHash('sha256').update(a).digest();
    const hb = crypto.createHash('sha256').update(b).digest();
    return crypto.timingSafeEqual(ha, hb);
};

const isAuthenticated = (session) => !!session.isLoggedIn;

const getLoginPageData = () => ({ error: null });

const authenticateUser = async (username, password) => {
    const expectedUser = process.env.ADMIN_USER;
    const expectedPassword = process.env.ADMIN_PASSWORD;
    if (!expectedUser || !expectedPassword) {
        return { success: false, error: 'Admin login is not configured' };
    }
    if (typeof username !== 'string' || typeof password !== 'string') {
        return { success: false, error: 'Access Denied' };
    }
    const userOk = safeEqual(username, expectedUser);
    const passwordOk = safeEqual(password, expectedPassword);
    if (userOk && passwordOk) {
        return { success: true, redirect: '/admin/dashboard' };
    }
    return { success: false, error: 'Access Denied' };
};

const logoutUser = async (session) => {
    return new Promise((resolve, reject) => {
        session.destroy((err) => (err ? reject(err) : resolve({ redirect: '/admin/login' })));
    });
};

module.exports = {
    isAuthenticated,
    getLoginPageData,
    authenticateUser,
    logoutUser
};
