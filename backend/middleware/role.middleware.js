// Use after authMiddleware. Users created before roles existed default to admin.
const requireRole = (...roles) => (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role || "admin")) {
        return res.status(403).json({ success: false, message: "You don't have permission to do this." });
    }
    next();
};

export default requireRole;
