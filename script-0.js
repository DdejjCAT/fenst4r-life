var Do = Object.defineProperty;
var Io = (t, e, r) => e in t ? Do(t, e, {
    enumerable: !0,
    configurable: !0,
    writable: !0,
    value: r
}) : t[e] = r;
var Se = (t, e, r) => Io(t, typeof e != "symbol" ? e + "" : e, r);
(function() {
    const e = document.createElement("link").relList;
    if (e && e.supports && e.supports("modulepreload")) return;
    for (const s of document.querySelectorAll('link[rel="modulepreload"]')) i(s);
    new MutationObserver(s => {
        for (const a of s)
            if (a.type === "childList")
                for (const f of a.addedNodes) f.tagName === "LINK" && f.rel === "modulepreload" && i(f)
    }).observe(document, {
        childList: !0,
        subtree: !0
    });

    function r(s) {
        const a = {};
        return s.integrity && (a.integrity = s.integrity), s.referrerPolicy && (a.referrerPolicy = s.referrerPolicy), s.crossOrigin === "use-credentials" ? a.credentials = "include" : s.crossOrigin === "anonymous" ? a.credentials = "omit" : a.credentials = "same-origin", a
    }

    function i(s) {
        if (s.ep) return;
        s.ep = !0;
        const a = r(s);
        fetch(s.href, a)
    }
})();
var pe = typeof globalThis < "u" ? globalThis : typeof window < "u" ? window : typeof global < "u" ? global : typeof self < "u" ? self : {};

function Oo(t) {
    return t && t.__esModule && Object.prototype.hasOwnProperty.call(t, "default") ? t.default : t
}

function Po(t) {
    if (t.__esModule) return t;
    var e = t.default;
    if (typeof e == "function") {
        var r = function i() {
            return this instanceof i ? Reflect.construct(e, arguments, this.constructor) : e.apply(this, arguments)
        };
        r.prototype = e.prototype
    } else r = {};
    return Object.defineProperty(r, "__esModule", {
        value: !0
    }), Object.keys(t).forEach(function(i) {
        var s = Object.getOwnPropertyDescriptor(t, i);
        Object.defineProperty(r, i, s.get ? s : {
            enumerable: !0,
            get: function() {
                return t[i]
            }
        })
    }), r
}
var qe = {
        DEBUG: !1,
        LIB_VERSION: "2.53.0"
    },
    V;
if (typeof window > "u") {
    var Bs = {
        hostname: ""
    };
    V = {
        navigator: {
            userAgent: ""
        },
        document: {
            location: Bs,
            referrer: ""
        },
        screen: {
            width: 0,
            height: 0
        },
        location: Bs
    }
} else V = window;
var ko = 24 * 60 * 60 * 1e3,
    fn = Array.prototype,
    Vo = Function.prototype,
    vf = Object.prototype,
    rt = fn.slice,
    Rr = vf.toString,
    un = vf.hasOwnProperty,
    ce = V.console,
    nt = V.navigator,
    z = V.document,
    vr = V.opera,
    Gr = V.screen,
    ke = nt.userAgent,
    Un = Vo.bind,
    Us = fn.forEach,
    Ks = fn.indexOf,
    ws = fn.map,
    $o = Array.isArray,
    Qn = {},
    l = {
        trim: function(t) {
            return t.replace(/^[\s\uFEFF\xA0]+|[\s\uFEFF\xA0]+$/g, "")
        }
    },
    H = {
        log: function() {
            if (qe.DEBUG && !l.isUndefined(ce) && ce) try {
                ce.log.apply(ce, arguments)
            } catch {
                l.each(arguments, function(e) {
                    ce.log(e)
                })
            }
        },
        warn: function() {
            if (qe.DEBUG && !l.isUndefined(ce) && ce) {
                var t = ["Mixpanel warning:"].concat(l.toArray(arguments));
                try {
                    ce.warn.apply(ce, t)
                } catch {
                    l.each(t, function(r) {
                        ce.warn(r)
                    })
                }
            }
        },
        error: function() {
            if (qe.DEBUG && !l.isUndefined(ce) && ce) {
                var t = ["Mixpanel error:"].concat(l.toArray(arguments));
                try {
                    ce.error.apply(ce, t)
                } catch {
                    l.each(t, function(r) {
                        ce.error(r)
                    })
                }
            }
        },
        critical: function() {
            if (!l.isUndefined(ce) && ce) {
                var t = ["Mixpanel error:"].concat(l.toArray(arguments));
                try {
                    ce.error.apply(ce, t)
                } catch {
                    l.each(t, function(r) {
                        ce.error(r)
                    })
                }
            }
        }
    },
    Kn = function(t, e) {
        return function() {
            return arguments[0] = "[" + e + "] " + arguments[0], t.apply(H, arguments)
        }
    },
    di = function(t) {
        return {
            log: Kn(H.log, t),
            error: Kn(H.error, t),
            critical: Kn(H.critical, t)
        }
    };
l.bind = function(t, e) {
    var r, i;
    if (Un && t.bind === Un) return Un.apply(t, rt.call(arguments, 1));
    if (!l.isFunction(t)) throw new TypeError;
    return r = rt.call(arguments, 2), i = function() {
        if (!(this instanceof i)) return t.apply(e, r.concat(rt.call(arguments)));
        var s = {};
        s.prototype = t.prototype;
        var a = new s;
        s.prototype = null;
        var f = t.apply(a, r.concat(rt.call(arguments)));
        return Object(f) === f ? f : a
    }, i
};
l.each = function(t, e, r) {
    if (t != null) {
        if (Us && t.forEach === Us) t.forEach(e, r);
        else if (t.length === +t.length) {
            for (var i = 0, s = t.length; i < s; i++)
                if (i in t && e.call(r, t[i], i, t) === Qn) return
        } else
            for (var a in t)
                if (un.call(t, a) && e.call(r, t[a], a, t) === Qn) return
    }
};
l.extend = function(t) {
    return l.each(rt.call(arguments, 1), function(e) {
        for (var r in e) e[r] !== void 0 && (t[r] = e[r])
    }), t
};
l.isArray = $o || function(t) {
    return Rr.call(t) === "[object Array]"
};
l.isFunction = function(t) {
    try {
        return /^\s*\bfunction\b/.test(t)
    } catch {
        return !1
    }
};
l.isArguments = function(t) {
    return !!(t && un.call(t, "callee"))
};
l.toArray = function(t) {
    return t ? t.toArray ? t.toArray() : l.isArray(t) || l.isArguments(t) ? rt.call(t) : l.values(t) : []
};
l.map = function(t, e, r) {
    if (ws && t.map === ws) return t.map(e, r);
    var i = [];
    return l.each(t, function(s) {
        i.push(e.call(r, s))
    }), i
};
l.keys = function(t) {
    var e = [];
    return t === null || l.each(t, function(r, i) {
        e[e.length] = i
    }), e
};
l.values = function(t) {
    var e = [];
    return t === null || l.each(t, function(r) {
        e[e.length] = r
    }), e
};
l.include = function(t, e) {
    var r = !1;
    return t === null ? r : Ks && t.indexOf === Ks ? t.indexOf(e) != -1 : (l.each(t, function(i) {
        if (r || (r = i === e)) return Qn
    }), r)
};
l.includes = function(t, e) {
    return t.indexOf(e) !== -1
};
l.inherit = function(t, e) {
    return t.prototype = new e, t.prototype.constructor = t, t.superclass = e.prototype, t
};
l.isObject = function(t) {
    return t === Object(t) && !l.isArray(t)
};
l.isEmptyObject = function(t) {
    if (l.isObject(t)) {
        for (var e in t)
            if (un.call(t, e)) return !1;
        return !0
    }
    return !1
};
l.isUndefined = function(t) {
    return t === void 0
};
l.isString = function(t) {
    return Rr.call(t) == "[object String]"
};
l.isDate = function(t) {
    return Rr.call(t) == "[object Date]"
};
l.isNumber = function(t) {
    return Rr.call(t) == "[object Number]"
};
l.isElement = function(t) {
    return !!(t && t.nodeType === 1)
};
l.encodeDates = function(t) {
    return l.each(t, function(e, r) {
        l.isDate(e) ? t[r] = l.formatDate(e) : l.isObject(e) && (t[r] = l.encodeDates(e))
    }), t
};
l.timestamp = function() {
    return Date.now = Date.now || function() {
        return +new Date
    }, Date.now()
};
l.formatDate = function(t) {
    function e(r) {
        return r < 10 ? "0" + r : r
    }
    return t.getUTCFullYear() + "-" + e(t.getUTCMonth() + 1) + "-" + e(t.getUTCDate()) + "T" + e(t.getUTCHours()) + ":" + e(t.getUTCMinutes()) + ":" + e(t.getUTCSeconds())
};
l.strip_empty_properties = function(t) {
    var e = {};
    return l.each(t, function(r, i) {
        l.isString(r) && r.length > 0 && (e[i] = r)
    }), e
};
l.truncate = function(t, e) {
    var r;
    return typeof t == "string" ? r = t.slice(0, e) : l.isArray(t) ? (r = [], l.each(t, function(i) {
        r.push(l.truncate(i, e))
    })) : l.isObject(t) ? (r = {}, l.each(t, function(i, s) {
        r[s] = l.truncate(i, e)
    })) : r = t, r
};
l.JSONEncode = function() {
    return function(t) {
        var e = t,
            r = function(s) {
                var a = /[\\"\x00-\x1f\x7f-\x9f\u00ad\u0600-\u0604\u070f\u17b4\u17b5\u200c-\u200f\u2028-\u202f\u2060-\u206f\ufeff\ufff0-\uffff]/g,
                    f = {
                        "\b": "\\b",
                        "	": "\\t",
                        "\n": "\\n",
                        "\f": "\\f",
                        "\r": "\\r",
                        '"': '\\"',
                        "\\": "\\\\"
                    };
                return a.lastIndex = 0, a.test(s) ? '"' + s.replace(a, function(u) {
                    var o = f[u];
                    return typeof o == "string" ? o : "\\u" + ("0000" + u.charCodeAt(0).toString(16)).slice(-4)
                }) + '"' : '"' + s + '"'
            },
            i = function(s, a) {
                var f = "",
                    u = "    ",
                    o = 0,
                    c = "",
                    p = "",
                    R = 0,
                    x = f,
                    g = [],
                    m = a[s];
                switch (m && typeof m == "object" && typeof m.toJSON == "function" && (m = m.toJSON(s)), typeof m) {
                    case "string":
                        return r(m);
                    case "number":
                        return isFinite(m) ? String(m) : "null";
                    case "boolean":
                    case "null":
                        return String(m);
                    case "object":
                        if (!m) return "null";
                        if (f += u, g = [], Rr.apply(m) === "[object Array]") {
                            for (R = m.length, o = 0; o < R; o += 1) g[o] = i(o, m) || "null";
                            return p = g.length === 0 ? "[]" : f ? `[
` + f + g.join(`,
` + f) + `
` + x + "]" : "[" + g.join(",") + "]", f = x, p
                        }
                        for (c in m) un.call(m, c) && (p = i(c, m), p && g.push(r(c) + (f ? ": " : ":") + p));
                        return p = g.length === 0 ? "{}" : f ? "{" + g.join(",") + x + "}" : "{" + g.join(",") + "}", f = x, p
                }
            };
        return i("", {
            "": e
        })
    }
}();
l.JSONDecode = function() {
    var t, e, r = {
            '"': '"',
            "\\": "\\",
            "/": "/",
            b: "\b",
            f: "\f",
            n: `
`,
            r: "\r",
            t: "	"
        },
        i, s = function(g) {
            var m = new SyntaxError(g);
            throw m.at = t, m.text = i, m
        },
        a = function(g) {
            return g && g !== e && s("Expected '" + g + "' instead of '" + e + "'"), e = i.charAt(t), t += 1, e
        },
        f = function() {
            var g, m = "";
            for (e === "-" && (m = "-", a("-")); e >= "0" && e <= "9";) m += e, a();
            if (e === ".")
                for (m += "."; a() && e >= "0" && e <= "9";) m += e;
            if (e === "e" || e === "E")
                for (m += e, a(), (e === "-" || e === "+") && (m += e, a()); e >= "0" && e <= "9";) m += e, a();
            if (g = +m, !isFinite(g)) s("Bad number");
            else return g
        },
        u = function() {
            var g, m, C = "",
                B;
            if (e === '"')
                for (; a();) {
                    if (e === '"') return a(), C;
                    if (e === "\\")
                        if (a(), e === "u") {
                            for (B = 0, m = 0; m < 4 && (g = parseInt(a(), 16), !!isFinite(g)); m += 1) B = B * 16 + g;
                            C += String.fromCharCode(B)
                        } else if (typeof r[e] == "string") C += r[e];
                    else break;
                    else C += e
                }
            s("Bad string")
        },
        o = function() {
            for (; e && e <= " ";) a()
        },
        c = function() {
            switch (e) {
                case "t":
                    return a("t"), a("r"), a("u"), a("e"), !0;
                case "f":
                    return a("f"), a("a"), a("l"), a("s"), a("e"), !1;
                case "n":
                    return a("n"), a("u"), a("l"), a("l"), null
            }
            s('Unexpected "' + e + '"')
        },
        p, R = function() {
            var g = [];
            if (e === "[") {
                if (a("["), o(), e === "]") return a("]"), g;
                for (; e;) {
                    if (g.push(p()), o(), e === "]") return a("]"), g;
                    a(","), o()
                }
            }
            s("Bad array")
        },
        x = function() {
            var g, m = {};
            if (e === "{") {
                if (a("{"), o(), e === "}") return a("}"), m;
                for (; e;) {
                    if (g = u(), o(), a(":"), Object.hasOwnProperty.call(m, g) && s('Duplicate key "' + g + '"'), m[g] = p(), o(), e === "}") return a("}"), m;
                    a(","), o()
                }
            }
            s("Bad object")
        };
    return p = function() {
            switch (o(), e) {
                case "{":
                    return x();
                case "[":
                    return R();
                case '"':
                    return u();
                case "-":
                    return f();
                default:
                    return e >= "0" && e <= "9" ? f() : c()
            }
        },
        function(g) {
            var m;
            return i = g, t = 0, e = " ", m = p(), o(), e && s("Syntax error"), m
        }
}();
l.base64Encode = function(t) {
    var e = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=",
        r, i, s, a, f, u, o, c, p = 0,
        R = 0,
        x = "",
        g = [];
    if (!t) return t;
    t = l.utf8Encode(t);
    do r = t.charCodeAt(p++), i = t.charCodeAt(p++), s = t.charCodeAt(p++), c = r << 16 | i << 8 | s, a = c >> 18 & 63, f = c >> 12 & 63, u = c >> 6 & 63, o = c & 63, g[R++] = e.charAt(a) + e.charAt(f) + e.charAt(u) + e.charAt(o); while (p < t.length);
    switch (x = g.join(""), t.length % 3) {
        case 1:
            x = x.slice(0, -2) + "==";
            break;
        case 2:
            x = x.slice(0, -1) + "=";
            break
    }
    return x
};
l.utf8Encode = function(t) {
    t = (t + "").replace(/\r\n/g, `
`).replace(/\r/g, `
`);
    var e = "",
        r, i, s = 0,
        a;
    for (r = i = 0, s = t.length, a = 0; a < s; a++) {
        var f = t.charCodeAt(a),
            u = null;
        f < 128 ? i++ : f > 127 && f < 2048 ? u = String.fromCharCode(f >> 6 | 192, f & 63 | 128) : u = String.fromCharCode(f >> 12 | 224, f >> 6 & 63 | 128, f & 63 | 128), u !== null && (i > r && (e += t.substring(r, i)), e += u, r = i = a + 1)
    }
    return i > r && (e += t.substring(r, t.length)), e
};
l.UUID = function() {
    var t = function() {
            var i = 1 * new Date,
                s;
            if (V.performance && V.performance.now) s = V.performance.now();
            else
                for (s = 0; i == 1 * new Date;) s++;
            return i.toString(16) + Math.floor(s).toString(16)
        },
        e = function() {
            return Math.random().toString(16).replace(".", "")
        },
        r = function() {
            var i = ke,
                s, a, f = [],
                u = 0;

            function o(c, p) {
                var R, x = 0;
                for (R = 0; R < p.length; R++) x |= f[R] << R * 8;
                return c ^ x
            }
            for (s = 0; s < i.length; s++) a = i.charCodeAt(s), f.unshift(a & 255), f.length >= 4 && (u = o(u, f), f = []);
            return f.length > 0 && (u = o(u, f)), u.toString(16)
        };
    return function() {
        var i = (Gr.height * Gr.width).toString(16);
        return t() + "-" + e() + "-" + r() + "-" + i + "-" + t()
    }
}();
var Ns = ["ahrefsbot", "ahrefssiteaudit", "baiduspider", "bingbot", "bingpreview", "chrome-lighthouse", "facebookexternal", "petalbot", "pinterest", "screaming frog", "yahoo! slurp", "yandexbot", "adsbot-google", "apis-google", "duplexweb-google", "feedfetcher-google", "google favicon", "google web preview", "google-read-aloud", "googlebot", "googleweblight", "mediapartners-google", "storebot-google"];
l.isBlockedUA = function(t) {
    var e;
    for (t = t.toLowerCase(), e = 0; e < Ns.length; e++)
        if (t.indexOf(Ns[e]) !== -1) return !0;
    return !1
};
l.HTTPBuildQuery = function(t, e) {
    var r, i, s = [];
    return l.isUndefined(e) && (e = "&"), l.each(t, function(a, f) {
        r = encodeURIComponent(a.toString()), i = encodeURIComponent(f), s[s.length] = i + "=" + r
    }), s.join(e)
};
l.getQueryParam = function(t, e) {
    e = e.replace(/[[]/, "\\[").replace(/[\]]/, "\\]");
    var r = "[\\?&]" + e + "=([^&#]*)",
        i = new RegExp(r),
        s = i.exec(t);
    if (s === null || s && typeof s[1] != "string" && s[1].length) return "";
    var a = s[1];
    try {
        a = decodeURIComponent(a)
    } catch {
        H.error("Skipping decoding for malformed query param: " + a)
    }
    return a.replace(/\+/g, " ")
};
l.cookie = {
    get: function(t) {
        for (var e = t + "=", r = z.cookie.split(";"), i = 0; i < r.length; i++) {
            for (var s = r[i]; s.charAt(0) == " ";) s = s.substring(1, s.length);
            if (s.indexOf(e) === 0) return decodeURIComponent(s.substring(e.length, s.length))
        }
        return null
    },
    parse: function(t) {
        var e;
        try {
            e = l.JSONDecode(l.cookie.get(t)) || {}
        } catch {}
        return e
    },
    set_seconds: function(t, e, r, i, s, a, f) {
        var u = "",
            o = "",
            c = "";
        if (f) u = "; domain=" + f;
        else if (i) {
            var p = Ds(z.location.hostname);
            u = p ? "; domain=." + p : ""
        }
        if (r) {
            var R = new Date;
            R.setTime(R.getTime() + r * 1e3), o = "; expires=" + R.toGMTString()
        }
        a && (s = !0, c = "; SameSite=None"), s && (c += "; secure"), z.cookie = t + "=" + encodeURIComponent(e) + o + "; path=/" + u + c
    },
    set: function(t, e, r, i, s, a, f) {
        var u = "",
            o = "",
            c = "";
        if (f) u = "; domain=" + f;
        else if (i) {
            var p = Ds(z.location.hostname);
            u = p ? "; domain=." + p : ""
        }
        if (r) {
            var R = new Date;
            R.setTime(R.getTime() + r * 24 * 60 * 60 * 1e3), o = "; expires=" + R.toGMTString()
        }
        a && (s = !0, c = "; SameSite=None"), s && (c += "; secure");
        var x = t + "=" + encodeURIComponent(e) + o + "; path=/" + u + c;
        return z.cookie = x, x
    },
    remove: function(t, e, r) {
        l.cookie.set(t, "", -1, e, !1, !1, r)
    }
};
var wn = null,
    jr = function(t, e) {
        if (wn !== null && !e) return wn;
        var r = !0;
        try {
            t = t || window.localStorage;
            var i = "__mplss_" + vi(8),
                s = "xyz";
            t.setItem(i, s), t.getItem(i) !== s && (r = !1), t.removeItem(i)
        } catch {
          