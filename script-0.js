var ia = Object.defineProperty;
var oa = (t, e, r) => e in t ? ia(t, e, {
    enumerable: !0,
    configurable: !0,
    writable: !0,
    value: r
}) : t[e] = r;
var sa = (t, e) => () => (e || t((e = {
    exports: {}
}).exports, e), e.exports);
var se = (t, e, r) => (oa(t, typeof e != "symbol" ? e + "" : e, r), r);
var Bm = sa((Gm, zs) => {
    (function() {
        const e = document.createElement("link").relList;
        if (e && e.supports && e.supports("modulepreload")) return;
        for (const i of document.querySelectorAll('link[rel="modulepreload"]')) n(i);
        new MutationObserver(i => {
            for (const o of i)
                if (o.type === "childList")
                    for (const s of o.addedNodes) s.tagName === "LINK" && s.rel === "modulepreload" && n(s)
        }).observe(document, {
            childList: !0,
            subtree: !0
        });

        function r(i) {
            const o = {};
            return i.integrity && (o.integrity = i.integrity), i.referrerPolicy && (o.referrerPolicy = i.referrerPolicy), i.crossOrigin === "use-credentials" ? o.credentials = "include" : i.crossOrigin === "anonymous" ? o.credentials = "omit" : o.credentials = "same-origin", o
        }

        function n(i) {
            if (i.ep) return;
            i.ep = !0;
            const o = r(i);
            fetch(i.href, o)
        }
    })();
    var pe = typeof globalThis < "u" ? globalThis : typeof window < "u" ? window : typeof global < "u" ? global : typeof self < "u" ? self : {};

    function aa(t) {
        return t && t.__esModule && Object.prototype.hasOwnProperty.call(t, "default") ? t.default : t
    }
    var Re = {
            DEBUG: !1,
            LIB_VERSION: "2.48.1"
        },
        V;
    if (typeof window > "u") {
        var ti = {
            hostname: ""
        };
        V = {
            navigator: {
                userAgent: ""
            },
            document: {
                location: ti,
                referrer: ""
            },
            screen: {
                width: 0,
                height: 0
            },
            location: ti
        }
    } else V = window;
    var Sr = Array.prototype,
        ca = Function.prototype,
        _o = Object.prototype,
        Le = Sr.slice,
        Ht = _o.toString,
        wr = _o.hasOwnProperty,
        X = V.console,
        je = V.navigator,
        G = V.document,
        Xt = V.opera,
        ar = V.screen,
        Oe = je.userAgent,
        Gr = ca.bind,
        ri = Sr.forEach,
        ni = Sr.indexOf,
        ii = Sr.map,
        ua = Array.isArray,
        rn = {},
        c = {
            trim: function(t) {
                return t.replace(/^[\s\uFEFF\xA0]+|[\s\uFEFF\xA0]+$/g, "")
            }
        },
        B = {
            log: function() {
                if (Re.DEBUG && !c.isUndefined(X) && X) try {
                    X.log.apply(X, arguments)
                } catch {
                    c.each(arguments, function(e) {
                        X.log(e)
                    })
                }
            },
            warn: function() {
                if (Re.DEBUG && !c.isUndefined(X) && X) {
                    var t = ["Mixpanel warning:"].concat(c.toArray(arguments));
                    try {
                        X.warn.apply(X, t)
                    } catch {
                        c.each(t, function(r) {
                            X.warn(r)
                        })
                    }
                }
            },
            error: function() {
                if (Re.DEBUG && !c.isUndefined(X) && X) {
                    var t = ["Mixpanel error:"].concat(c.toArray(arguments));
                    try {
                        X.error.apply(X, t)
                    } catch {
                        c.each(t, function(r) {
                            X.error(r)
                        })
                    }
                }
            },
            critical: function() {
                if (!c.isUndefined(X) && X) {
                    var t = ["Mixpanel error:"].concat(c.toArray(arguments));
                    try {
                        X.error.apply(X, t)
                    } catch {
                        c.each(t, function(r) {
                            X.error(r)
                        })
                    }
                }
            }
        },
        Yr = function(t, e) {
            return function() {
                return arguments[0] = "[" + e + "] " + arguments[0], t.apply(B, arguments)
            }
        },
        yn = function(t) {
            return {
                log: Yr(B.log, t),
                error: Yr(B.error, t),
                critical: Yr(B.critical, t)
            }
        };
    c.bind = function(t, e) {
        var r, n;
        if (Gr && t.bind === Gr) return Gr.apply(t, Le.call(arguments, 1));
        if (!c.isFunction(t)) throw new TypeError;
        return r = Le.call(arguments, 2), n = function() {
            if (!(this instanceof n)) return t.apply(e, r.concat(Le.call(arguments)));
            var i = {};
            i.prototype = t.prototype;
            var o = new i;
            i.prototype = null;
            var s = t.apply(o, r.concat(Le.call(arguments)));
            return Object(s) === s ? s : o
        }, n
    };
    c.each = function(t, e, r) {
        if (t != null) {
            if (ri && t.forEach === ri) t.forEach(e, r);
            else if (t.length === +t.length) {
                for (var n = 0, i = t.length; n < i; n++)
                    if (n in t && e.call(r, t[n], n, t) === rn) return
            } else
                for (var o in t)
                    if (wr.call(t, o) && e.call(r, t[o], o, t) === rn) return
        }
    };
    c.extend = function(t) {
        return c.each(Le.call(arguments, 1), function(e) {
            for (var r in e) e[r] !== void 0 && (t[r] = e[r])
        }), t
    };
    c.isArray = ua || function(t) {
        return Ht.call(t) === "[object Array]"
    };
    c.isFunction = function(t) {
        try {
            return /^\s*\bfunction\b/.test(t)
        } catch {
            return !1
        }
    };
    c.isArguments = function(t) {
        return !!(t && wr.call(t, "callee"))
    };
    c.toArray = function(t) {
        return t ? t.toArray ? t.toArray() : c.isArray(t) || c.isArguments(t) ? Le.call(t) : c.values(t) : []
    };
    c.map = function(t, e, r) {
        if (ii && t.map === ii) return t.map(e, r);
        var n = [];
        return c.each(t, function(i) {
            n.push(e.call(r, i))
        }), n
    };
    c.keys = function(t) {
        var e = [];
        return t === null || c.each(t, function(r, n) {
            e[e.length] = n
        }), e
    };
    c.values = function(t) {
        var e = [];
        return t === null || c.each(t, function(r) {
            e[e.length] = r
        }), e
    };
    c.include = function(t, e) {
        var r = !1;
        return t === null ? r : ni && t.indexOf === ni ? t.indexOf(e) != -1 : (c.each(t, function(n) {
            if (r || (r = n === e)) return rn
        }), r)
    };
    c.includes = function(t, e) {
        return t.indexOf(e) !== -1
    };
    c.inherit = function(t, e) {
        return t.prototype = new e, t.prototype.constructor = t, t.superclass = e.prototype, t
    };
    c.isObject = function(t) {
        return t === Object(t) && !c.isArray(t)
    };
    c.isEmptyObject = function(t) {
        if (c.isObject(t)) {
            for (var e in t)
                if (wr.call(t, e)) return !1;
            return !0
        }
        return !1
    };
    c.isUndefined = function(t) {
        return t === void 0
    };
    c.isString = function(t) {
        return Ht.call(t) == "[object String]"
    };
    c.isDate = function(t) {
        return Ht.call(t) == "[object Date]"
    };
    c.isNumber = function(t) {
        return Ht.call(t) == "[object Number]"
    };
    c.isElement = function(t) {
        return !!(t && t.nodeType === 1)
    };
    c.encodeDates = function(t) {
        return c.each(t, function(e, r) {
            c.isDate(e) ? t[r] = c.formatDate(e) : c.isObject(e) && (t[r] = c.encodeDates(e))
        }), t
    };
    c.timestamp = function() {
        return Date.now = Date.now || function() {
            return +new Date
        }, Date.now()
    };
    c.formatDate = function(t) {
        function e(r) {
            return r < 10 ? "0" + r : r
        }
        return t.getUTCFullYear() + "-" + e(t.getUTCMonth() + 1) + "-" + e(t.getUTCDate()) + "T" + e(t.getUTCHours()) + ":" + e(t.getUTCMinutes()) + ":" + e(t.getUTCSeconds())
    };
    c.strip_empty_properties = function(t) {
        var e = {};
        return c.each(t, function(r, n) {
            c.isString(r) && r.length > 0 && (e[n] = r)
        }), e
    };
    c.truncate = function(t, e) {
        var r;
        return typeof t == "string" ? r = t.slice(0, e) : c.isArray(t) ? (r = [], c.each(t, function(n) {
            r.push(c.truncate(n, e))
        })) : c.isObject(t) ? (r = {}, c.each(t, function(n, i) {
            r[i] = c.truncate(n, e)
        })) : r = t, r
    };
    c.JSONEncode = function() {
        return function(t) {
            var e = t,
                r = function(i) {
                    var o = /[\\"\x00-\x1f\x7f-\x9f\u00ad\u0600-\u0604\u070f\u17b4\u17b5\u200c-\u200f\u2028-\u202f\u2060-\u206f\ufeff\ufff0-\uffff]/g,
                        s = {
                            "\b": "\\b",
                            "        ": "\\t",
                            "\n": "\\n",
                            "\f": "\\f",
                            "\r": "\\r",
                            '"': '\\"',
                            "\\": "\\\\"
                        };
                    return o.lastIndex = 0, o.test(i) ? '"' + i.replace(o, function(a) {
                        var u = s[a];
                        return typeof u == "string" ? u : "\\u" + ("0000" + a.charCodeAt(0).toString(16)).slice(-4)
                    }) + '"' : '"' + i + '"'
                },
                n = function(i, o) {
                    var s = "",
                        a = "    ",
                        u = 0,
                        f = "",
                        h = "",
                        m = 0,
                        y = s,
                        b = [],
                        O = o[i];
                    switch (O && typeof O == "object" && typeof O.toJSON == "function" && (O = O.toJSON(i)), typeof O) {
                        case "string":
                            return r(O);
                        case "number":
                            return isFinite(O) ? String(O) : "null";
                        case "boolean":
                        case "null":
                            return String(O);
                        case "object":
                            if (!O) return "null";
                            if (s += a, b = [], Ht.apply(O) === "[object Array]") {
                                for (m = O.length, u = 0; u < m; u += 1) b[u] = n(u, O) || "null";
                                return h = b.length === 0 ? "[]" : s ? `[
` + s + b.join(`,
` + s) + `
` + y + "]" : "[" + b.join(",") + "]", s = y, h
                            }
                            for (f in O) wr.call(O, f) && (h = n(f, O), h && b.push(r(f) + (s ? ": " : ":") + h));
                            return h = b.length === 0 ? "{}" : s ? "{" + b.join(",") + y + "}" : "{" + b.join(",") + "}", s = y, h
                    }
                };
            return n("", {
                "": e
            })
        }
    }();
    c.JSONDecode = function() {
        var t, e, r = {
                '"': '"',
                "\\": "\\",
                "/": "/",
                b: "\b",
                f: "\f",
                n: `
`,
                r: "\r",
                t: "        "
            },
            n, i = function(b) {
                var O = new SyntaxError(b);
                throw O.at = t, O.text = n, O
            },
            o = function(b) {
                return b && b !== e && i("Expected '" + b + "' instead of '" + e + "'"), e = n.charAt(t), t += 1, e
            },
            s = function() {
                var b, O = "";
                for (e === "-" && (O = "-", o("-")); e >= "0" && e <= "9";) O += e, o();
                if (e === ".")
                    for (O += "."; o() && e >= "0" && e <= "9";) O += e;
                if (e === "e" || e === "E")
                    for (O += e, o(), (e === "-" || e === "+") && (O += e, o()); e >= "0" && e <= "9";) O += e, o();
                if (b = +O, !isFinite(b)) i("Bad number");
                else return b
            },
            a = function() {
                var b, O, T = "",
                    A;
                if (e === '"')
                    for (; o();) {
                        if (e === '"') return o(), T;
                        if (e === "\\")
                            if (o(), e === "u") {
                                for (A = 0, O = 0; O < 4 && (b = parseInt(o(), 16), !!isFinite(b)); O += 1) A = A * 16 + b;
                                T += String.fromCharCode(A)
                            } else if (typeof r[e] == "string") T += r[e];
                        else break;
                        else T += e
                    }
                i("Bad string")
            },
            u = function() {
                for (; e && e <= " ";) o()
            },
            f = function() {
                switch (e) {
                    case "t":
                        return o("t"), o("r"), o("u"), o("e"), !0;
                    case "f":
                        return o("f"), o("a"), o("l"), o("s"), o("e"), !1;
                    case "n":
                        return o("n"), o("u"), o("l"), o("l"), null
                }
                i('Unexpected "' + e + '"')
            },
            h, m = function() {
                var b = [];
                if (e === "[") {
                    if (o("["), u(), e === "]") return o("]"), b;
                    for (; e;) {
                        if (b.push(h()), u(), e === "]") return o("]"), b;
                        o(","), u()
                    }
                }
                i("Bad array")
            },
            y = function() {
                var b, O = {};
                if (e === "{") {
                    if (o("{"), u(), e === "}") return o("}"), O;
                    for (; e;) {
                        if (b = a(), u(), o(":"), Object.hasOwnProperty.call(O, b) && i('Duplicate key "' + b + '"'), O[b] = h(), u(), e === "}") return o("}"), O;
                        o(","), u()
                    }
                }
                i("Bad object")
            };
        return h = function() {
                switch (u(), e) {
                    case "{":
                        return y();
                    case "[":
                        return m();
                    case '"':
                        return a();
                    case "-":
                        return s();
                    default:
                        return e >= "0" && e <= "9" ? s() : f()
                }
            },
            function(b) {
                var O;
                return n = b, t = 0, e = " ", O = h(), u(), e && i("Syntax error"), O
            }
    }();
    c.base64Encode = function(t) {
        var e = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=",
            r, n, i, o, s, a, u, f, h = 0,
            m = 0,
            y = "",
            b = [];
        if (!t) return t;
        t = c.utf8Encode(t);
        do r = t.charCodeAt(h++), n = t.charCodeAt(h++), i = t.charCodeAt(h++), f = r << 16 | n << 8 | i, o = f >> 18 & 63, s = f >> 12 & 63, a = f >> 6 & 63, u = f & 63, b[m++] = e.charAt(o) + e.charAt(s) + e.charAt(a) + e.charAt(u); while (h < t.length);
        switch (y = b.join(""), t.length % 3) {
            case 1:
                y = y.slice(0, -2) + "==";
                break;
            case 2:
                y = y.slice(0, -1) + "=";
                break
        }
        return y
    };
    c.utf8Encode = function(t) {
        t = (t + "").replace(/\r\n/g, `
`).replace(/\r/g, `
`);
        var e = "",
            r, n, i = 0,
            o;
        for (r = n = 0, i = t.length, o = 0; o < i; o++) {
            var s = t.charCodeAt(o),
                a = null;
            s < 128 ? n++ : s > 127 && s < 2048 ? a = String.fromCharCode(s >> 6 | 192, s & 63 | 128) : a = String.fromCharCode(s >> 12 | 224, s >> 6 & 63 | 128, s & 63 | 128), a !== null && (n > r && (e += t.substring(r, n)), e += a, r = n = o + 1)
        }
        return n > r && (e += t.substring(r, t.length)), e
    };
    c.UUID = function() {
        var t = function() {
                var n = 1 * new Date,
                    i;
                if (V.performance && V.performance.now) i = V.performance.now();
                else
                    for (i = 0; n == 1 * new Date;) i++;
                return n.toString(16) + Math.floor(i).toString(16)
            },
            e = function() {
                return Math.random().toString(16).replace(".", "")
            },
            r = function() {
                var n = Oe,
                    i, o, s = [],
                    a = 0;

                function u(f, h) {
                    var m, y = 0;
                    for (m = 0; m < h.length; m++) y |= s[m] << m * 8;
                    return f ^ y
                }
                for (i = 0; i < n.length; i++) o = n.charCodeAt(i), s.unshift(o & 255), s.length >= 4 && (a = u(a, s), s = []);
                return s.length > 0 && (a = u(a, s)), a.toString(16)
            };
        return function() {
            var n = (ar.height * ar.width).toString(16);
            return t() + "-" + e() + "-" + r() + "-" + n + "-" + t()
        }
    }();
    var oi = ["ahrefsbot", "baiduspider", "bingbot", "bingpreview", "chrome-lighthouse", "facebookexternal", "petalbot", "pinterest", "screaming frog", "yahoo! slurp", "yandexbot", "adsbot-google", "apis-google", "duplexweb-google", "feedfetcher-google", "google favicon", "google web preview", "google-read-aloud", "googlebot", "googleweblight", "mediapartners-google", "storebot-google"];
    c.isBlockedUA = function(t) {
        var e;
        for (t = t.toLowerCase(), e = 0; e < oi.length; e++)
            if (t.indexOf(oi[e]) !== -1) return !0;
        return !1
    };
    c.HTTPBuildQuery = function(t, e) {
        var r, n, i = [];
        return c.isUndefined(e) && (e = "&"), c.each(t, function(o, s) {
            r = encodeURIComponent(o.toString()), n = encodeURIComponent(s), i[i.length] = n + "=" + r
        }), i.join(e)
    };
    c.getQueryParam = function(t, e) {
        e = e.replace(/[[]/, "\\[").replace(/[\]]/, "\\]");
        var r = "[\\?&]" + e + "=([^&#]*)",
            n = new RegExp(r),
            i = n.exec(t);
        if (i === null || i && typeof i[1] != "string" && i[1].length) return "";
        var o = i[1];
        try {
            o = decodeURIComponent(o)
        } catch {
            B.error("Skipping decoding for malformed query param: " + o)
        }
        return o.replace(/\+/g, " ")
    };
    c.cookie = {
        get: function(t) {
            for (var e = t + "=", r = G.cookie.split(";"), n = 0; n < r.length; n++) {
                for (var i = r[n]; i.charAt(0) == " ";) i = i.substring(1, i.length);
                if (i.indexOf(e) === 0) return decodeURIComponent(i.substring(e.length, i.length))
            }
            return null
        },
        parse: function(t) {
            var e;
            try {
                e = c.JSONDecode(c.cookie.get(t)) || {}
            } catch {}
            return e
        },
        set_seconds: function(t, e, r, n, i, o, s) {
            var a = "",
    