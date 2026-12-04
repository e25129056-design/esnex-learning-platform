const { getModel } = require("../config/adapter");

/**
 * Get deep analytics for admin dashboard
 */
exports.getDeepAnalytics = async (req, res) => {
  try {
    const AssessmentAttempt = getModel("AssessmentAttempt");
    const StandardAssessment = getModel("StandardAssessment");
    const User = getModel("User");

    // 1. Get all marked or submitted attempts
    const attempts = await AssessmentAttempt.find({
      status: { $in: ["marked", "submitted", "completed"] }
    });

    if (!attempts || attempts.length === 0) {
      return res.json({
        message: "No data available yet",
        summary: { totalAttempts: 0, avgScore: 0, passRate: 0 },
        subjectBreakdown: [],
        topStudents: [],
        trends: []
      });
    }

    // 2. Summary stats
    const totalAttempts = attempts.length;
    const totalScore = attempts.reduce((sum, a) => sum + (a.percentage || 0), 0);
    const avgScore = totalScore / totalAttempts;
    const passCount = attempts.filter(a => a.passed || (a.percentage >= 50)).length;
    const passRate = (passCount / totalAttempts) * 100;

    // 3. Subject-wise breakdown
    const subjectStats = {};
    for (const attempt of attempts) {
      // For standard assessments, we might need to fetch the subject from the assessment if not in attempt
      let subject = attempt.subject;
      if (!subject && attempt.assessmentId) {
         const assessment = await StandardAssessment.findById(attempt.assessmentId);
         subject = assessment?.subject || "Unknown";
      }
      subject = subject || "General";

      if (!subjectStats[subject]) {
        subjectStats[subject] = { subject, count: 0, totalScore: 0, passes: 0 };
      }
      subjectStats[subject].count += 1;
      subjectStats[subject].totalScore += (attempt.percentage || 0);
      if (attempt.passed || (attempt.percentage >= 50)) {
        subjectStats[subject].passes += 1;
      }
    }

    const subjectBreakdown = Object.values(subjectStats).map(s => ({
      subject: s.subject,
      avgScore: s.totalScore / s.count,
      passRate: (s.passes / s.count) * 100,
      attempts: s.count
    }));

    // 4. Topic-wise breakdown
    const topicStats = {};
    for (const attempt of attempts) {
      if (Array.isArray(attempt.topicAnalysis)) {
        for (const topicItem of attempt.topicAnalysis) {
          const tName = topicItem.topic || "General";
          if (!topicStats[tName]) {
            topicStats[tName] = { topic: tName, totalScore: 0, count: 0, totalMarks: 0, obtainedMarks: 0 };
          }
          topicStats[tName].totalScore += (topicItem.percentage || 0);
          topicStats[tName].count += 1;
          topicStats[tName].obtainedMarks += (topicItem.obtainedMarks || 0);
          topicStats[tName].totalMarks += (topicItem.totalMarks || 0);
        }
      }
    }

    const topicBreakdown = Object.values(topicStats).map(t => ({
      topic: t.topic,
      avgScore: t.totalScore / t.count,
      precision: (t.obtainedMarks / t.totalMarks) * 100,
      samples: t.count
    })).sort((a, b) => b.precision - a.precision);

    // 5. Top Students
    const studentStats = {};
    for (const attempt of attempts) {
      const sId = String(attempt.studentId);
      if (!studentStats[sId]) {
        studentStats[sId] = { id: sId, totalScore: 0, count: 0 };
      }
      studentStats[sId].totalScore += (attempt.percentage || 0);
      studentStats[sId].count += 1;
    }

    const sortedStudents = await Promise.all(
      Object.values(studentStats)
        .map(async (s) => {
          const user = await User.findById(s.id);
          return {
            name: user?.name || "Student",
            email: user?.email || "Unknown",
            avgScore: s.totalScore / s.count,
            attempts: s.count
          };
        })
    );
    
    const topStudents = sortedStudents
      .sort((a, b) => b.avgScore - a.avgScore)
      .slice(0, 5);

    // 5. Growth Trends (Last 6 months)
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const trendStats = {};
    
    // Initialize last 6 months
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${monthNames[d.getMonth()]} ${d.getFullYear()}`;
      trendStats[key] = { month: key, attempts: 0 };
    }

    for (const attempt of attempts) {
      const date = new Date(attempt.createdAt || attempt.submittedAt || Date.now());
      const key = `${monthNames[date.getMonth()]} ${date.getFullYear()}`;
      if (trendStats[key]) {
        trendStats[key].attempts += 1;
      }
    }

    const trends = Object.values(trendStats);

    res.json({
      summary: {
        totalAttempts,
        avgScore,
        passRate,
        passCount
      },
      subjectBreakdown,
      topicBreakdown,
      topStudents,
      trends
    });
  } catch (error) {
    console.error("Deep analytics error:", error);
    res.status(500).json({ error: error.message });
  }
};
