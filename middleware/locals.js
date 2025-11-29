const toDate = (v) => {
    if (v == null || v === "") return null;
    if (v instanceof Date) return isNaN(v) ? null : v;

    const ms =
        typeof v === "number"
            ? v
            : typeof v === "string"
              ? Number(v.trim())
              : NaN;

    if (!isNaN(ms)) {
        return new Date(ms < 1e12 ? ms * 1000 : ms);
    }

    if (typeof v === "string") {
        const d = new Date(v.trim().replace(" ", "T"));
        return isNaN(d) ? null : d;
    }

    return null;
};

const formatDateTime = (v) => {
    const d = toDate(v);
    if (!d) return "N/A";

    const base = d.toLocaleString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
    });

    const day = d.getDate();
    const suffix =
        day % 100 >= 11 && day % 100 <= 13
            ? "th"
            : day % 10 === 1
              ? "st"
              : day % 10 === 2
                ? "nd"
                : day % 10 === 3
                  ? "rd"
                  : "th";

    return base.replace(/\d+,/, `${day}${suffix},`);
};

module.exports = (req, res, next) => {
    res.locals.formatDateTime = formatDateTime;
    next();
};
