const assert = require("assert");
const { loadQuestionsFromFiles } = require("../utils/examLoader");
const {
  normalizeQuestionItems,
  removeQuestionAnswers,
} = require("../services/questionGenerator.service");

async function runTests() {
  let passed = 0;
  const test = async (name, fn) => {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  };

  await test("Mathematics theory (wassce_2024.json) formats {working, final} as strings with part.text", async () => {
    const raw = await loadQuestionsFromFiles("mathematics", "theory", ["wassce_2024.json"]);
    assert.ok(raw.length > 0, "Expected Mathematics 2024 theory questions to load");

    const normalized = normalizeQuestionItems(raw, "mathematics/theory");
    const q1 = normalized.find((q) => Number(q.number) === 1);
    assert.ok(q1, "Expected question 1 in wassce_2024.json");
    assert.ok(q1.text.includes("relationship between t, P and V"), "Expected part.text to be included in question text");
    assert.strictEqual(typeof q1.sampleAnswer, "string", "sampleAnswer must be a string");
    assert.strictEqual(typeof q1.modelAnswer, "string", "modelAnswer must be a string");
    assert.strictEqual(typeof q1.working, "string", "working must be a string");
    assert.strictEqual(typeof q1.finalAnswer, "string", "finalAnswer must be a string");
    assert.ok(q1.working.includes("t = kV/P"), "Expected working steps for question 1");
    assert.ok(q1.finalAnswer.includes("62.5 minutes"), "Expected final answer for question 1");

    // Ensure zero questions have raw object sampleAnswer/modelAnswer/working/finalAnswer
    normalized.forEach((q, idx) => {
      for (const field of ["sampleAnswer", "modelAnswer", "working", "finalAnswer", "text", "prompt"]) {
        if (q[field] !== undefined) {
          assert.strictEqual(
            typeof q[field],
            "string",
            `Math theory question ${idx + 1} field ${field} must be string, got ${typeof q[field]}`
          );
        }
      }
    });
  });

  await test("Physics practical normalizes question_images and answer_images and stringifies table answers", async () => {
    const raw = await loadQuestionsFromFiles("physics", "practical", ["questions.json"]);
    assert.ok(raw.length > 0, "Expected Physics practical questions to load");

    const normalized = normalizeQuestionItems(raw, "physics/practical");
    const withImages = normalized.filter((q) => q.image);
    assert.ok(withImages.length > 0, "Expected Physics practical questions with normalized image paths");
    withImages.forEach((q) => {
      const imgs = Array.isArray(q.image) ? q.image : [q.image];
      imgs.forEach((src) => {
        assert.ok(
          src.startsWith("/questions/physics/images/"),
          `Expected normalized physics image URL, got: ${src}`
        );
      });
    });

    const withAnswerImages = normalized.filter((q) => Array.isArray(q.answerImages) && q.answerImages.length > 0);
    assert.ok(withAnswerImages.length > 0, "Expected Physics practical questions with normalized answerImages");
    withAnswerImages.forEach((q) => {
      q.answerImages.forEach((src) => {
        assert.ok(
          src.startsWith("/questions/physics/images/"),
          `Expected normalized physics answerImage URL, got: ${src}`
        );
      });
    });

    normalized.forEach((q, idx) => {
      assert.strictEqual(typeof q.sampleAnswer, "string", `Physics practical ${idx + 1} sampleAnswer must be string`);
      assert.strictEqual(typeof q.modelAnswer, "string", `Physics practical ${idx + 1} modelAnswer must be string`);
      if (Array.isArray(q.parts)) {
        q.parts.forEach((part) => {
          if (part.answerText !== undefined) {
            assert.strictEqual(typeof part.answerText, "string", "part.answerText must be string");
          }
        });
      }
    });
    console.log(`  (Physics practical loaded: raw=${raw.length}, normalized=${normalized.length}, withImages=${withImages.length}, withAnswerImages=${withAnswerImages.length})`);
  });

  await test("Biology practical formats object/table answers cleanly as strings", async () => {
    const raw = await loadQuestionsFromFiles("biology", "practical", ["biology_practical_2024.json"]);
    if (!raw.length) {
      console.log("  (Skipped: biology_practical_2024.json returned 0 items)");
      return;
    }
    const normalized = normalizeQuestionItems(raw, "biology/practical");
    normalized.forEach((q, idx) => {
      assert.strictEqual(typeof q.sampleAnswer, "string", `Biology practical ${idx + 1} sampleAnswer must be string`);
      assert.strictEqual(typeof q.modelAnswer, "string", `Biology practical ${idx + 1} modelAnswer must be string`);
    });
  });

  await test("removeQuestionAnswers strips solutions, working, answerImages, and nested part answers while preserving question images", async () => {
    const sample = [
      {
        questionId: "phys_prac_1",
        text: "Measure y",
        image: ["/questions/physics/images/2023/prac_a_q1_metre_rule_diagram.jpg"],
        answerImages: ["/questions/physics/images/2023/prac_ans_q1_graph_minus1_vs_y.jpg"],
        sampleAnswer: "Working / Steps:\n...\n\nFinal Answer:\n80",
        modelAnswer: "80",
        working: "15 mp = 1000 + 200",
        finalAnswer: "mp = 80",
        steps: ["step 1", "step 2"],
        solution: "Full solution",
        parts: [
          {
            label: "a",
            question: "Find slope",
            question_images: ["/questions/physics/images/2023/prac_a_q1_metre_rule_diagram.jpg"],
            answer: { columns: ["x", "y"], rows: [[1, 2]] },
            answerText: "x | y\n1 | 2",
            answer_images: ["/questions/physics/images/2023/prac_ans_q1_graph_minus1_vs_y.jpg"],
            sub: [
              {
                label: "i",
                text: "Calculate",
                answer: "4",
                answerText: "4",
                solution: "2 + 2 = 4",
              },
            ],
          },
        ],
      },
    ];

    const sanitized = removeQuestionAnswers(sample);
    const q = sanitized[0];
    assert.deepStrictEqual(q.image, ["/questions/physics/images/2023/prac_a_q1_metre_rule_diagram.jpg"]);
    assert.strictEqual(q.answerImages, undefined);
    assert.strictEqual(q.sampleAnswer, undefined);
    assert.strictEqual(q.modelAnswer, undefined);
    assert.strictEqual(q.working, undefined);
    assert.strictEqual(q.finalAnswer, undefined);
    assert.strictEqual(q.steps, undefined);
    assert.strictEqual(q.solution, undefined);

    assert.deepStrictEqual(q.parts[0].question_images, ["/questions/physics/images/2023/prac_a_q1_metre_rule_diagram.jpg"]);
    assert.strictEqual(q.parts[0].answer, undefined);
    assert.strictEqual(q.parts[0].answerText, undefined);
    assert.strictEqual(q.parts[0].answer_images, undefined);
    assert.strictEqual(q.parts[0].sub[0].answer, undefined);
    assert.strictEqual(q.parts[0].sub[0].answerText, undefined);
    assert.strictEqual(q.parts[0].sub[0].solution, undefined);
  });

  await test("formatQuestionImages resolves direct Math theory items without parts", async () => {
    const directMath = [
      {
        number: 2,
        question: "Find x.",
        answer: {
          final: { x: "16" },
          working: { "": ["2x + 13 = 45", "2x = 32", "x = 16"] },
        },
      },
    ];
    const [q] = normalizeQuestionItems(directMath, "mathematics/theory");
    assert.strictEqual(typeof q.sampleAnswer, "string");
    assert.strictEqual(typeof q.working, "string");
    assert.strictEqual(typeof q.finalAnswer, "string");
    assert.ok(q.working.includes("2x = 32"));
    assert.ok(q.finalAnswer.includes("x: 16"));
  });

  console.log(`\nAll ${passed} review answers & images verification tests passed.`);
}

runTests().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
