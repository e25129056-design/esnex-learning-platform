process.env.NODE_ENV = "test";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("assert");
const HOMEPAGE_FILE = path.join(__dirname, "..", "collections", "homepage.json");
const HOMEPAGE_FILE_EXISTED = fs.existsSync(HOMEPAGE_FILE);
const HOMEPAGE_FILE_SNAPSHOT = HOMEPAGE_FILE_EXISTED ? fs.readFileSync(HOMEPAGE_FILE) : null;
const { getModel } = require("../config/adapter");
const { getHomepage, updateHomepage } = require("../controllers/homepageController");

function createMockReqRes(options = {}) {
  const req = {
    method: options.method || "GET",
    url: options.url || "/api/homepage",
    body: options.body || {},
    files: options.files || [],
    user: options.user || { _id: "admin123", roleString: "admin", email: "admin@esnex.com" },
    headers: options.headers || {},
  };

  const res = {
    statusCode: 200,
    headers: {},
    data: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    set(key, val) {
      this.headers[key] = val;
      return this;
    },
    json(payload) {
      this.data = payload;
      return this;
    },
  };

  return { req, res };
}

async function runTests() {
  console.log("==========================================================");
  console.log("ESNEX HOMEPAGE CMS PERSISTENCE AUDIT & REGRESSION SUITE");
  console.log("==========================================================\n");

  let passed = 0;
  let failed = 0;

  // Test 1: GET /api/homepage sets Cache-Control headers to prevent caching
  try {
    console.log("Test 1: GET /api/homepage includes anti-caching headers");
    const { req, res } = createMockReqRes({ method: "GET" });
    await getHomepage(req, res);
    assert.strictEqual(res.statusCode, 200);
    assert(res.data && res.data.homepage, "Should return homepage object");
    assert.strictEqual(res.headers["Cache-Control"], "no-cache, no-store, must-revalidate");
    console.log("  ✅ PASS: Cache-Control headers are properly set\n");
    passed++;
  } catch (err) {
    console.error("  ❌ FAIL Test 1:", err.message, "\n");
    failed++;
  }

  // Test 2: Validation of malformed or missing payload
  try {
    console.log("Test 2: PUT /api/homepage rejects missing or invalid payload");
    const { req: emptyReq, res: emptyRes } = createMockReqRes({ method: "PUT", body: {} });
    await updateHomepage(emptyReq, emptyRes);
    assert.strictEqual(emptyRes.statusCode, 400);

    const { req: badReq, res: badRes } = createMockReqRes({ method: "PUT", body: { homepage: "invalid_json{" } });
    await updateHomepage(badReq, badRes);
    assert.strictEqual(badRes.statusCode, 400);
    console.log("  ✅ PASS: 400 Bad Request returned for invalid payloads\n");
    passed++;
  } catch (err) {
    console.error("  ❌ FAIL Test 2:", err.message, "\n");
    failed++;
  }

  // Test 3: Save custom Homepage CMS content
  const uniqueTimestamp = Date.now();
  const testTitle = `ESNEX Precision Testing Center ${uniqueTimestamp}`;
  const testBadge = "Official WAEC Accreditation";
  const customPopularCourses = [
    {
      label: "Accredited",
      title: `WAEC Physics Mastery ${uniqueTimestamp}`,
      teacher: "Dr. Kebba Touray",
      rating: "4.9",
      learners: "3.4k learners",
      level: "Advanced",
      lessons: "24 Lessons",
      duration: "14h 20m",
      price: "D3,500",
      imageUrl: "https://example.com/physics.jpg",
    },
  ];
  const customTestimonials = [
    {
      quote: `The best CBT testing platform I have used. ${uniqueTimestamp}`,
      name: "Mariama Ceesay",
      role: "WASSCE Gold Medalist",
      photoUrl: "https://example.com/mariama.jpg",
      approved: true,
      visible: true,
    },
  ];

  try {
    console.log("Test 3: PUT /api/homepage persists custom content (title, courses, testimonials)");
    const payload = {
      hero: {
        badge: testBadge,
        title: testTitle,
        subtitle: "Enterprise CBT examination preparation.",
        primaryCtaText: "Start Assessment",
        primaryCtaLink: "/assessments",
      },
      popularCoursesVisible: true,
      popularCoursesHeading: "Top Tier Courses",
      popularCourses: customPopularCourses,
      testimonialsVisible: true,
      testimonials: customTestimonials,
    };

    const { req, res } = createMockReqRes({
      method: "PUT",
      body: { homepage: JSON.stringify(payload) },
    });

    await updateHomepage(req, res);
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.data.homepage.hero.title, testTitle);
    assert.strictEqual(res.data.homepage.hero.badge, testBadge);
    assert.strictEqual(res.data.homepage.popularCourses.length, 1);
    assert.strictEqual(res.data.homepage.popularCourses[0].title, customPopularCourses[0].title);
    assert.strictEqual(res.data.homepage.popularCourses[0].price, "D3,500");
    assert.strictEqual(res.data.homepage.testimonials.length, 1);
    assert.strictEqual(res.data.homepage.testimonials[0].name, "Mariama Ceesay");
    console.log("  ✅ PASS: Successfully committed and confirmed canonical save response\n");
    passed++;
  } catch (err) {
    console.error("  ❌ FAIL Test 3:", err.message, "\n");
    failed++;
  }

  // Test 4: Verify hero and heroSlides synchronization
  try {
    console.log("Test 4: Verify hero module and heroSlides[0] stay synchronized");
    const { req, res } = createMockReqRes({ method: "GET" });
    await getHomepage(req, res);
    assert.strictEqual(res.statusCode, 200);
    const hp = res.data.homepage;
    assert.strictEqual(hp.hero.title, testTitle);
    assert(Array.isArray(hp.heroSlides) && hp.heroSlides.length > 0, "heroSlides must exist");
    assert.strictEqual(hp.heroSlides[0].title, testTitle, "heroSlides[0].title must match hero.title");
    assert.strictEqual(hp.heroSlides[0].tagline, testBadge, "heroSlides[0].tagline must match hero.badge");
    console.log("  ✅ PASS: hero and heroSlides[0] are in sync\n");
    passed++;
  } catch (err) {
    console.error("  ❌ FAIL Test 4:", err.message, "\n");
    failed++;
  }

  // Test 5: Verify subsequent GET requests never revert to default data
  try {
    console.log("Test 5: Repeated GET /api/homepage requests persist updated data");
    for (let i = 1; i <= 5; i++) {
      const { req, res } = createMockReqRes({ method: "GET" });
      await getHomepage(req, res);
      assert.strictEqual(res.data.homepage.hero.title, testTitle, `Attempt ${i}: Title reverted!`);
      assert.strictEqual(res.data.homepage.popularCourses[0].title, customPopularCourses[0].title, `Attempt ${i}: Course reverted!`);
      assert.strictEqual(res.data.homepage.testimonials[0].name, "Mariama Ceesay", `Attempt ${i}: Testimonial reverted!`);
    }
    console.log("  ✅ PASS: Verified 5 consecutive GET queries maintain exact persistent state\n");
    passed++;
  } catch (err) {
    console.error("  ❌ FAIL Test 5:", err.message, "\n");
    failed++;
  }

  // Test 6: Verify direct model lookup in persistent storage
  try {
    console.log("Test 6: Verify underlying model store contains canonical data");
    const HomepageSettings = getModel("HomepageSettings");
    const stored = await HomepageSettings.findOne().sort({ updatedAt: -1 });
    const storedData = typeof stored.toObject === "function" ? stored.toObject() : stored;
    assert.strictEqual(storedData.hero.title, testTitle);
    assert.strictEqual(storedData.popularCourses[0].title, customPopularCourses[0].title);
    assert.strictEqual(storedData.testimonials[0].name, "Mariama Ceesay");
    console.log("  ✅ PASS: Persistent store contains canonical saved document\n");
    passed++;
  } catch (err) {
    console.error("  ❌ FAIL Test 6:", err.message, "\n");
    failed++;
  }

  // Test 7: Verify empty customized arrays are not replaced by seed defaults
  try {
    console.log("Test 7: Verify empty customized arrays are preserved and not replaced by defaults");
    const payloadWithEmptyArrays = {
      hero: {
        badge: testBadge,
        title: testTitle,
      },
      popularCoursesVisible: false,
      popularCourses: [], // Admin intentionally emptied courses
      testimonialsVisible: false,
      testimonials: [], // Admin intentionally emptied testimonials
    };

    const { req: updateReq, res: updateRes } = createMockReqRes({
      method: "PUT",
      body: { homepage: JSON.stringify(payloadWithEmptyArrays) },
    });
    await updateHomepage(updateReq, updateRes);
    assert.strictEqual(updateRes.statusCode, 200);
    assert.strictEqual(updateRes.data.homepage.popularCourses.length, 0);
    assert.strictEqual(updateRes.data.homepage.testimonials.length, 0);

    // Verify GET also preserves the empty arrays without injecting seed defaults
    const { req: getReq, res: getRes } = createMockReqRes({ method: "GET" });
    await getHomepage(getReq, getRes);
    assert.strictEqual(getRes.data.homepage.popularCourses.length, 0);
    assert.strictEqual(getRes.data.homepage.testimonials.length, 0);
    console.log("  ✅ PASS: Custom empty arrays are respected and not overwritten by seed data\n");
    passed++;
  } catch (err) {
    console.error("  ❌ FAIL Test 7:", err.message, "\n");
    failed++;
  }

  // Restore the exact original CMS file so this test never replaces a user's
  // homepage configuration with test/sample content.
  try {
    if (HOMEPAGE_FILE_EXISTED) {
      fs.writeFileSync(HOMEPAGE_FILE, HOMEPAGE_FILE_SNAPSHOT);
    } else if (fs.existsSync(HOMEPAGE_FILE)) {
      fs.unlinkSync(HOMEPAGE_FILE);
    }
    console.log("Restored original homepage.json contents after the test.");
  } catch (restoreError) {
    console.error("CRITICAL: Could not restore homepage.json:", restoreError.message);
    failed++;
  }

  console.log("==========================================================");
  console.log(`TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log("==========================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error("Unexpected test suite error:", err);
  process.exit(1);
});
