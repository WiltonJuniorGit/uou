(function (global) {
  "use strict";

  function calculate(school, users) {
    const ranking = school.ranking || { method: "simple", scaleMax: 10, evaluations: [], missing: "ignore" };
    const eligible = school.memberIds.map(userId => {
      const user = users.find(item => item.id === userId);
      const normalized = (ranking.evaluations || [])
        .filter(evaluation => ranking.missing === "zero" || Number.isFinite(school.grades?.[userId]?.[evaluation.id]))
        .map(evaluation => {
          const score = school.grades?.[userId]?.[evaluation.id] ?? 0;
          return {
            percent: evaluation.max > 0 ? score / evaluation.max : 0
          };
        });

      if (!normalized.length) return { user, score: null };
      const scale = Number(ranking.scaleMax) || 10;
      let score;
      if (ranking.method === "sum") {
        score = normalized.reduce((sum, item) => sum + item.percent * scale, 0);
      } else if (ranking.method === "highest") {
        score = Math.max(...normalized.map(item => item.percent * scale));
      } else {
        score = normalized.reduce((sum, item) => sum + item.percent, 0) / normalized.length * scale;
      }

      return { user, score };
    }).filter(row => row.user).sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity));

    let position = 0;
    let previousScore = null;
    return eligible.map((row, index) => {
      if (row.score !== null && row.score !== previousScore) position = index + 1;
      previousScore = row.score;
      return { ...row, position: row.score === null ? null : position };
    });
  }

  global.UOURanking = Object.freeze({ calculate });
})(window);
