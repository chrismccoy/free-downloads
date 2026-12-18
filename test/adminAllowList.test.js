const http = require("http");
const test = require("node:test");
const assert = require("node:assert/strict");
const { ROOT, makeSandbox, startServer } = require("./helpers");
const path = require("path");
const { guardPaths } = require(path.join(ROOT, "middleware", "adminAllowList"));

const { getAdminAllowedIps, getTrustProxy } = require(
  path.join(ROOT, "utils", "config"),
);

const LOGIN = "/admin/login";
const ADMIN_PATHS = [
  ["GET", "/admin/login", false],
  ["POST", "/admin/login", false],
  ["POST", "/admin/logout", false],
  ["GET", "/admin/dashboard", false],
  ["POST", "/admin/items/add", false],
  ["POST", "/admin/item/1/upsert", false],
  ["POST", "/admin/items/generate-screenshot/1", true],
  ["GET", "/admin/categories", false],
  ["GET", "/js/admin.js", false],
];
const PUBLIC_PATHS = ["/"];
const PUBLIC_CSS = "app.css";
const SCRIPT_MARKER = "setupConfirmation";

const hasLoginForm = (html) =>
  /name="password"|name="username"|name="_csrf"/.test(html);

async function withApp(env, fn) {
  const sandbox = makeSandbox();
  const server = await startServer(sandbox, { env });
  try {
    assert.equal(
      server.exited,
      false,
      `server exited early:\n${server.output()}`,
    );
    const send = async (method, url, { xff, json = false } = {}) => {
      const headers = {};
      if (xff !== undefined) headers["X-Forwarded-For"] = xff;
      if (json) headers.Accept = "application/json";
      const res = await fetch(server.url + url, {
        method,
        headers,
        redirect: "manual",
      });
      return {
        status: res.status,
        headers: res.headers,
        text: await res.text(),
      };
    };
    const raw = (rawPath) =>
      new Promise((resolve, reject) => {
        const req = http.request(
          {
            host: "127.0.0.1",
            port: server.port,
            method: "GET",
            path: rawPath,
          },
          (res) => {
            let body = "";
            res.setEncoding("utf8");
            res.on("data", (d) => {
              body += d;
            });
            res.on("end", () => resolve({ status: res.statusCode, body }));
          },
        );
        req.on("error", reject);
        req.end();
      });
    return await fn({ send, raw, server });
  } finally {
    await server.stop();
  }
}

async function startFails(env) {
  const sandbox = makeSandbox();
  const server = await startServer(sandbox, { env });
  try {
    assert.equal(
      server.exited,
      true,
      "server started but should have refused to",
    );
    return { code: server.code, output: server.output() };
  } finally {
    await server.stop();
  }
}

test("C1: list unset gives an empty list", () => {
  assert.deepEqual(getAdminAllowedIps({}), []);
});

test("C2: entries are trimmed and blanks dropped", () => {
  assert.deepEqual(
    getAdminAllowedIps({ ADMIN_ALLOWED_IPS: " 203.0.113.4 ,, 198.51.100.7," }),
    ["203.0.113.4", "198.51.100.7"],
  );
});

test("C3: IPv6 is lowercased", () => {
  assert.deepEqual(getAdminAllowedIps({ ADMIN_ALLOWED_IPS: "2001:DB8::1" }), [
    "2001:db8::1",
  ]);
});

test("C4: IPv4-mapped IPv6 is stored as IPv4", () => {
  assert.deepEqual(
    getAdminAllowedIps({ ADMIN_ALLOWED_IPS: "::ffff:203.0.113.4" }),
    ["203.0.113.4"],
  );
});

test("C5: CIDR entries are masked to their network", () => {
  assert.deepEqual(
    getAdminAllowedIps({ ADMIN_ALLOWED_IPS: "192.168.1.77/24, 2001:db8::/32" }),
    ["192.168.1.0/24", "2001:db8::/32"],
  );
});

test("trust proxy parsing: unset is false, digits are numbers, other text passes through", () => {
  assert.equal(getTrustProxy({}), false);
  assert.equal(getTrustProxy({ TRUST_PROXY: "" }), false);
  assert.equal(getTrustProxy({ TRUST_PROXY: "0" }), 0);
  assert.equal(getTrustProxy({ TRUST_PROXY: "1" }), 1);
  assert.equal(getTrustProxy({ TRUST_PROXY: "loopback" }), "loopback");
});

test("trust proxy parsing: signed integers", () => {
  assert.equal(getTrustProxy({ TRUST_PROXY: "-1" }), -1);
  assert.equal(getTrustProxy({ TRUST_PROXY: "+1" }), 1);
});

test("trust proxy parsing: true and false words are booleans, case-insensitive", () => {
  assert.equal(getTrustProxy({ TRUST_PROXY: "true" }), true);
  assert.equal(getTrustProxy({ TRUST_PROXY: " TRUE " }), true);
  assert.equal(getTrustProxy({ TRUST_PROXY: "False" }), false);
  assert.equal(getTrustProxy({ TRUST_PROXY: "2" }), 2);
  assert.equal(getTrustProxy({ TRUST_PROXY: "loopback" }), "loopback");
});

test("TRUST_PROXY=true starts with a list and uses the forwarded address", async () => {
  await withApp(
    { ADMIN_ALLOWED_IPS: "203.0.113.4", TRUST_PROXY: "true" },
    async ({ send }) => {
      assert.equal(
        (await send("GET", LOGIN, { xff: "203.0.113.4" })).status,
        200,
      );
      assert.equal(
        (await send("GET", LOGIN, { xff: "198.51.100.9" })).status,
        403,
      );
    },
  );
});

test("TRUST_PROXY=false with a list stops the server naming both variables", async () => {
  const { code, output } = await startFails({
    ADMIN_ALLOWED_IPS: "203.0.113.4",
    TRUST_PROXY: "false",
  });
  assert.equal(code, 1);
  assert.match(output, /ADMIN_ALLOWED_IPS/);
  assert.match(output, /TRUST_PROXY/);
});

test("C6: bad entries stop the server at startup naming ADMIN_ALLOWED_IPS", async () => {
  for (const bad of ["203.0.113.4, nonsense", "192.168.1.0/33"]) {
    const { code, output } = await startFails({
      TRUST_PROXY: "1",
      ADMIN_ALLOWED_IPS: bad,
    });
    assert.notEqual(code, 0, bad);
    assert.match(output, /ADMIN_ALLOWED_IPS/, bad);
  }
});

test("C7: a list without TRUST_PROXY stops the server at startup", async () => {
  for (const trust of [undefined, "0", "-1"]) {
    const { code, output } = await startFails({
      ADMIN_ALLOWED_IPS: "203.0.113.4",
      TRUST_PROXY: trust,
    });
    assert.notEqual(code, 0, String(trust));
    assert.match(output, /ADMIN_ALLOWED_IPS/);
    assert.match(output, /TRUST_PROXY/);
  }
});

test("TRUST_PROXY=-1 without a list starts", async () => {
  await withApp({ TRUST_PROXY: "-1" }, async ({ send }) => {
    assert.equal((await send("GET", LOGIN)).status, 200);
  });
});

test("C8: TRUST_PROXY with no list starts", async () => {
  await withApp({ TRUST_PROXY: "1" }, async ({ send }) => {
    assert.equal((await send("GET", LOGIN)).status, 200);
  });
});

test("R5: a list of only separators means no restriction and needs no proxy", async () => {
  assert.deepEqual(getAdminAllowedIps({ ADMIN_ALLOWED_IPS: " , ," }), []);
  await withApp({ ADMIN_ALLOWED_IPS: " , ," }, async ({ send }) => {
    assert.equal((await send("GET", LOGIN)).status, 200);
  });
});

test("A1: list unset leaves the login open", async () => {
  await withApp({}, async ({ send }) => {
    const res = await send("GET", LOGIN);
    assert.equal(res.status, 200);
    assert.match(res.text, /name="password"/);
  });
});

test("A2: the direct address is allowed when listed", async () => {
  await withApp(
    { ADMIN_ALLOWED_IPS: "203.0.113.4, 127.0.0.1", TRUST_PROXY: "1" },
    async ({ send }) => {
      assert.equal((await send("GET", LOGIN)).status, 200);
    },
  );
});

test("A3: a mapped IPv4 address matches its IPv4 entry", async () => {
  await withApp(
    { ADMIN_ALLOWED_IPS: "198.51.100.7", TRUST_PROXY: "1" },
    async ({ send }) => {
      assert.equal(
        (await send("GET", LOGIN, { xff: "::ffff:198.51.100.7" })).status,
        200,
      );
    },
  );
});

test("A4: loopback range allows the local address", async () => {
  await withApp(
    { ADMIN_ALLOWED_IPS: "127.0.0.0/8", TRUST_PROXY: "1" },
    async ({ send }) => {
      assert.equal((await send("GET", LOGIN)).status, 200);
    },
  );
});

test("A5: a range that excludes the address is refused", async () => {
  await withApp(
    { ADMIN_ALLOWED_IPS: "10.0.0.0/8", TRUST_PROXY: "1" },
    async ({ send }) => {
      assert.equal((await send("GET", LOGIN)).status, 403);
    },
  );
});

test("A6: IPv4 range edges use the forwarded address", async () => {
  await withApp(
    { ADMIN_ALLOWED_IPS: "203.0.113.0/24", TRUST_PROXY: "1" },
    async ({ send }) => {
      assert.equal(
        (await send("GET", LOGIN, { xff: "203.0.113.99" })).status,
        200,
      );
      assert.equal(
        (await send("GET", LOGIN, { xff: "203.0.114.1" })).status,
        403,
      );
    },
  );
});

test("A7: IPv6 range edges", async () => {
  await withApp(
    { ADMIN_ALLOWED_IPS: "2001:db8::/32", TRUST_PROXY: "1" },
    async ({ send }) => {
      assert.equal(
        (await send("GET", LOGIN, { xff: "2001:db8:5::9" })).status,
        200,
      );
      assert.equal(
        (await send("GET", LOGIN, { xff: "2001:db9::9" })).status,
        403,
      );
    },
  );
});

test("A8: single address and range together", async () => {
  await withApp(
    { ADMIN_ALLOWED_IPS: "198.51.100.7, 203.0.113.0/24", TRUST_PROXY: "1" },
    async ({ send }) => {
      assert.equal(
        (await send("GET", LOGIN, { xff: "198.51.100.7" })).status,
        200,
      );
      assert.equal(
        (await send("GET", LOGIN, { xff: "203.0.113.8" })).status,
        200,
      );
      assert.equal(
        (await send("GET", LOGIN, { xff: "198.51.100.8" })).status,
        403,
      );
    },
  );
});

test("R3: uppercase IPv6 from the proxy matches", async () => {
  await withApp(
    { ADMIN_ALLOWED_IPS: "2001:db8::1", TRUST_PROXY: "1" },
    async ({ send }) => {
      assert.equal(
        (await send("GET", LOGIN, { xff: "2001:DB8::1" })).status,
        200,
      );
    },
  );
});

test("D1 D2 D3 D6 R1 R2 R4: refusal for an address not on the list", async () => {
  await withApp(
    { ADMIN_ALLOWED_IPS: "203.0.113.4", TRUST_PROXY: "1" },
    async ({ send }) => {
      const res = await send("GET", LOGIN);
      assert.equal(res.status, 403);
      assert.ok(!hasLoginForm(res.text));
      assert.match(res.text, /<h1[^>]*>\s*Access denied\s*<\/h1>/);
      assert.ok(
        res.text.includes(
          "This address is not on the allow list for this install.",
        ),
      );
      assert.ok(!res.text.includes("127.0.0.1"));
      assert.ok(!res.text.includes("ADMIN_ALLOWED_IPS"));
      assert.equal(res.headers.get("cache-control"), "no-store");
      assert.equal(res.headers.get("x-robots-tag"), "noindex");

      const upper = await send("GET", "/ADMIN/login");
      assert.equal(upper.status, 403);
      assert.ok(!hasLoginForm(upper.text));
      assert.equal((await send("GET", "/Admin")).status, 403);

      assert.equal(
        (await send("GET", LOGIN, { xff: "203.0.113.4, 10.0.0.9" })).status,
        403,
      );

      assert.equal((await send("HEAD", LOGIN)).status, 403);
      assert.equal((await send("DELETE", LOGIN)).status, 403);

      const owner = await send("GET", LOGIN, { xff: "203.0.113.4" });
      assert.equal(owner.status, 200);
      assert.match(owner.text, /name="password"/);
    },
  );
});

test("D4: every admin path is refused, screenshot with JSON", async () => {
  await withApp(
    { ADMIN_ALLOWED_IPS: "203.0.113.4", TRUST_PROXY: "1" },
    async ({ send }) => {
      for (const [method, url, wantsJson] of ADMIN_PATHS) {
        const res = await send(method, url, { json: wantsJson });
        assert.equal(res.status, 403, `${method} ${url}`);
        assert.equal(
          res.headers.get("cache-control"),
          "no-store",
          `${method} ${url}`,
        );
        assert.equal(
          res.headers.get("x-robots-tag"),
          "noindex",
          `${method} ${url}`,
        );
        if (wantsJson) {
          assert.deepEqual(
            JSON.parse(res.text),
            { error: "Forbidden" },
            `${method} ${url}`,
          );
        } else {
          assert.ok(!hasLoginForm(res.text), `${method} ${url}`);
          assert.ok(!res.text.includes(SCRIPT_MARKER), `${method} ${url}`);
        }
      }
    },
  );
});

test("D4: /js/admin.js path variants are refused for a refused address", async () => {
  await withApp(
    { ADMIN_ALLOWED_IPS: "203.0.113.4", TRUST_PROXY: "1" },
    async ({ raw }) => {
      const variants = [
        "/js//admin.js",
        "/js/%61dmin.js",
        "/js/admin%2ejs",
        "/js/./admin.js",
        "/js/x/../admin.js",
        "/JS/ADMIN.JS",
        "/js/admin.js/",
      ];
      for (const url of variants) {
        const res = await raw(url);
        assert.equal(res.status, 403, url);
        assert.ok(!res.body.includes(SCRIPT_MARKER), url);
      }
    },
  );
});

test("D4: double-encoded admin script path is not served", async () => {
  await withApp(
    { ADMIN_ALLOWED_IPS: "203.0.113.4", TRUST_PROXY: "1" },
    async ({ raw }) => {
      const res = await raw("/js/%2561dmin.js");
      assert.notEqual(res.status, 200);
      assert.ok(!res.body.includes(SCRIPT_MARKER));
    },
  );
});

test("D4: a public static file is still served to a refused address", async () => {
  await withApp(
    { ADMIN_ALLOWED_IPS: "203.0.113.4", TRUST_PROXY: "1" },
    async ({ send }) => {
      const res = await send("GET", "/css/" + PUBLIC_CSS);
      assert.equal(res.status, 200);
    },
  );
});

test("guardPaths: normalizes the path before matching", () => {
  const calls = [];
  const guard = () => calls.push("guard");
  const mw = guardPaths(["/js/admin.js"], guard);
  const run = (reqPath) => {
    calls.length = 0;
    mw({ path: reqPath }, {}, () => calls.push("next"));
    return calls.join(",");
  };
  assert.equal(run("/js/admin.js"), "guard");
  assert.equal(run("/js//admin.js"), "guard");
  assert.equal(run("/js/%61dmin.js"), "guard");
  assert.equal(run("/js/admin%2ejs"), "guard");
  assert.equal(run("/js/./admin.js"), "guard");
  assert.equal(run("/js/x/../admin.js"), "guard");
  assert.equal(run("/JS/ADMIN.JS"), "guard");
  assert.equal(run("/js/admin.js/"), "guard");
  assert.equal(run("/js/other.js"), "next");
  assert.equal(run("/"), "next");
  assert.equal(run("/js/%2561dmin.js"), "next");
  assert.equal(run("/js/%E0%A4%A.js"), "next");
});

test("D6: an allowed address still gets the admin script", async () => {
  await withApp(
    { ADMIN_ALLOWED_IPS: "203.0.113.4", TRUST_PROXY: "1" },
    async ({ send }) => {
      const res = await send("GET", "/js/admin.js", { xff: "203.0.113.4" });
      assert.equal(res.status, 200);
      assert.match(res.headers.get("content-type"), /javascript/);
      assert.ok(res.text.includes(SCRIPT_MARKER));
    },
  );
});

test("D5: public paths behave as with no list", async () => {
  const statuses = (env) =>
    withApp(env, async ({ send }) => {
      const out = [];
      for (const url of PUBLIC_PATHS) out.push((await send("GET", url)).status);
      return out;
    });
  const open = await statuses({});
  const restricted = await statuses({
    ADMIN_ALLOWED_IPS: "203.0.113.4",
    TRUST_PROXY: "1",
  });
  assert.deepEqual(open, [200]);
  assert.deepEqual(restricted, open);
});
