/* Pure sequence alignment. Shared by the reader and node:test regressions. */
(function (root) {
  "use strict";
  const normalize = (value) => String(value || "").normalize("NFKD")
    .replace(/\p{M}/gu, "").toLocaleLowerCase("es").replace(/[^\p{L}\p{N}]/gu, "");
  function tokens(text) {
    return Array.from(String(text || "").matchAll(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu),
      (m) => ({ text: m[0], key: normalize(m[0]), start: m.index, end: m.index + m[0].length }));
  }

  // Edit-distance alignment uses the entire ordered sequence as context. Unlike
  // a forward word search, a recognition typo cannot jump into a later paragraph.
  // Only exact normalized matches get anchors; substitutions stay unhighlighted.
  function align(expected, actual) {
    const n = expected.length, m = actual.length;
    const mapping = new Array(n).fill(-1);
    let prefix = 0;
    while (prefix < n && prefix < m && expected[prefix] === actual[prefix]) {
      mapping[prefix] = prefix;
      prefix += 1;
    }
    if (prefix === n || prefix === m) return mapping;
    let endN = n, endM = m;
    while (endN > prefix && endM > prefix && expected[endN - 1] === actual[endM - 1]) {
      mapping[--endN] = --endM;
    }
    const rows = endN - prefix, cols = endM - prefix;
    if (!rows || !cols) return mapping;
    const band = Math.abs(rows - cols) + 96;
    const width = Math.min(cols + 1, band * 2 + 1);
    // On book-length documents, use unique word-sequence anchors. Short local
    // gaps can still use edit-distance alignment; ambiguous spans stay unmarked.
    if ((rows + 1) * width > 16000000) {
      const gramSize = 6;
      const uniqueGrams = (sequence, start, stop) => {
        const found = new Map();
        for (let index = start; index + gramSize <= stop; index += 1) {
          const key = sequence.slice(index, index + gramSize).join("\u0001");
          found.set(key, found.has(key) ? -1 : index);
        }
        return found;
      };
      const expectedGrams = uniqueGrams(expected, prefix, endN);
      const actualGrams = uniqueGrams(actual, prefix, endM);
      const candidates = [];
      for (const [key, expectedIndex] of expectedGrams) {
        const actualIndex = actualGrams.get(key);
        if (expectedIndex >= 0 && actualIndex >= 0) candidates.push({expectedIndex, actualIndex});
      }

      // Longest increasing subsequence removes anchors that point backward in
      // the DOM, preserving the source order even when phrases repeat.
      const tails = [], tailCandidates = [], previousAnchor = new Int32Array(candidates.length).fill(-1);
      for (let index = 0; index < candidates.length; index += 1) {
        const actualIndex = candidates[index].actualIndex;
        let lo = 0, hi = tails.length;
        while (lo < hi) {
          const mid = (lo + hi) >>> 1;
          if (tails[mid] < actualIndex) lo = mid + 1;
          else hi = mid;
        }
        if (lo > 0) previousAnchor[index] = tailCandidates[lo - 1];
        tails[lo] = actualIndex;
        tailCandidates[lo] = index;
      }
      const anchors = [];
      for (let index = tailCandidates[tails.length - 1]; index != null && index >= 0; index = previousAnchor[index]) {
        anchors.push(candidates[index]);
      }
      anchors.reverse();

      const alignGap = (expectedStart, actualStart, expectedEnd, actualEnd) => {
        const gapRows = expectedEnd - expectedStart, gapCols = actualEnd - actualStart;
        if (!gapRows || !gapCols) return;
        const gapBand = Math.abs(gapRows - gapCols) + 96;
        const gapWidth = Math.min(gapCols + 1, gapBand * 2 + 1);
        if ((gapRows + 1) * gapWidth > 1000000) return;
        const local = align(expected.slice(expectedStart, expectedEnd), actual.slice(actualStart, actualEnd));
        for (let index = 0; index < local.length; index += 1) {
          if (local[index] >= 0) mapping[expectedStart + index] = actualStart + local[index];
        }
      };

      let expectedCursor = prefix, actualCursor = prefix;
      for (const anchor of anchors) {
        const expectedIndex = anchor.expectedIndex, actualIndex = anchor.actualIndex;
        // Overlapping anchors describe the same exact run; skip their duplicate.
        if (expectedIndex < expectedCursor || actualIndex < actualCursor) continue;
        alignGap(expectedCursor, actualCursor, expectedIndex, actualIndex);
        for (let index = 0; index < gramSize; index += 1) mapping[expectedIndex + index] = actualIndex + index;
        expectedCursor = expectedIndex + gramSize;
        actualCursor = actualIndex + gramSize;
      }
      alignGap(expectedCursor, actualCursor, endN, endM);
      return mapping;
    }
    const trace = [], origins = [];
    let previousLo = 0;
    let previous = Float64Array.from({length: Math.min(cols, band) + 1}, (_, j) => j);
    for (let i = 1; i <= rows; i += 1) {
      const lo = Math.max(0, i - band), hi = Math.min(cols, i + band);
      const current = new Float64Array(hi - lo + 1).fill(Infinity);
      const directions = new Uint8Array(hi - lo + 1);
      origins[i] = lo;
      if (lo === 0) { current[0] = i; directions[0] = 2; }
      for (let j = Math.max(1, lo); j <= hi; j += 1) {
        const equal = expected[prefix + i - 1] === actual[prefix + j - 1];
        let cost = (previous[j - 1 - previousLo] ?? Infinity) + (equal ? 0 : 2), direction = 1;
        const above = (previous[j - previousLo] ?? Infinity) + 1;
        const left = (current[j - 1 - lo] ?? Infinity) + 1;
        if (above < cost) { cost = above; direction = 2; }
        if (left < cost) { cost = left; direction = 3; }
        current[j - lo] = cost;
        directions[j - lo] = direction;
      }
      trace[i] = directions;
      previous = current;
      previousLo = lo;
    }
    let i = rows, j = cols;
    while (i > 0 && j > 0) {
      const direction = trace[i][j - origins[i]];
      if (direction === 1) {
        if (expected[prefix + i - 1] === actual[prefix + j - 1]) mapping[prefix + i - 1] = prefix + j - 1;
        i -= 1; j -= 1;
      } else if (direction === 2) i -= 1;
      else if (direction === 3) j -= 1;
      else break;
    }
    return mapping;
  }

  function timedTokens(words) {
    return (words || []).flatMap((word) => {
      const start = Number(word.start), end = Number(word.end);
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start) return [];
      // One recognized token can contain multiple written words. Their shared
      // timestamp is retained; no invented timing across a whole audio segment.
      return tokens(word.word).map((token) => ({ ...token, start, end }));
    }).sort((a, b) => a.start - b.start);
  }

  function atTime(items, time) {
    let lo = 0, hi = items.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (items[mid].start <= time) lo = mid + 1;
      else hi = mid;
    }
    const index = lo - 1;
    return index >= 0 && time <= items[index].end + 0.18 ? index : -1;
  }

  function timeline(durations, estimates) {
    let total = 0;
    const starts = [], lengths = [];
    estimates.forEach((estimate, index) => {
      starts.push(total);
      lengths.push(Number(durations[index]) > 0 ? Number(durations[index]) : Math.max(0.1, estimate));
      total += lengths[index];
    });
    return { starts, lengths, total, estimated: estimates.some((_, i) => !(Number(durations[i]) > 0)) };
  }

  function locate(timing, seconds) {
    const target = Math.max(0, Math.min(Number(seconds) || 0, timing.total));
    let part = timing.lengths.length - 1;
    for (let i = 0; i < timing.lengths.length; i += 1) {
      if (target < timing.starts[i] + timing.lengths[i]) { part = i; break; }
    }
    return { part, offset: target - (timing.starts[part] || 0) };
  }
  const api = { normalize, tokens, align, timedTokens, atTime, timeline, locate };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ReadAloudAlignment = api;
})(globalThis);
