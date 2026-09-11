// Run through playwright-cli run-code. Real cached audio only; no paid generation.
async (page) => {
  const base = "http://127.0.0.1:8765/";
  const source = "bibliografia/teorico-practico/ficha_de_clase_parmenides_1_20_08_26.md";
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const errors = [], checks = [];
  try {
  await page.unroute("**/api/**");
  page.removeAllListeners("pageerror");
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/api/**", async route => {
    const request = route.request(), url = request.url(), pathname = url.split("8765")[1].split("?")[0];
    if (pathname === "/api/read-aloud" && request.method() === "POST") {
      const response = await route.fetch(), manifest = await response.json();
      check(manifest.durations?.[0] && manifest.durations?.[1], "QA requires the first two cached MP3s");
      await route.fulfill({json:{...manifest, parts:2, parts_text:manifest.parts_text.slice(0,2), durations:manifest.durations.slice(0,2)}});
    } else if (["/api/read-aloud-audio","/api/read-aloud-alignment"].includes(pathname)) {
      check(Number(url.match(/[?&]part=(\d+)/)?.[1]) < 2, "QA must not synthesize new audio");
      await route.continue();
    } else if (request.method() === "POST") {
      await route.fulfill({status:409,json:{error:"QA: content writes and paid generation disabled"}});
    } else await route.continue();
  });
  await page.addInitScript(() => {
    if (window.__qaAudio) return;
    window.__qaAudio = [];
    const Original = window.Audio;
    window.Audio = function (...args) { const audio = new Original(...args); window.__qaAudio.push(audio); return audio; };
    window.Audio.prototype = Original.prototype;
  });
  await page.setViewportSize({width:1280,height:900});
  await page.goto(base);
  await page.reload();
  await page.goto(`${base}#/12001`);
  await page.locator(".home-bookmark-list").waitFor();
  check(await page.locator("#viewport").evaluate(el => el.scrollWidth <= el.clientWidth + 1), "HOME overflow");
  check(await page.locator(".home-bookmark-list").evaluate(el => el.scrollWidth <= el.clientWidth + 1), "Bookmarks overflow");
  checks.push("home/bookmarks fit");
  await page.locator("#settings-open").click();
  await page.waitForFunction(() => document.querySelector(".shell").inert);
  await page.locator("#settings-close").focus();
  await page.keyboard.press("Shift+Tab");
  check(await page.evaluate(() => document.activeElement.closest('[role="dialog"]') != null), "Focus escaped modal");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector(".shell").inert);
  check(await page.evaluate(() => document.activeElement.id === "settings-open"), "Focus not restored");
  checks.push("modal focus trap and restoration");
  for (const hash of ["12001/__progress__","12001/__cursada__","12012/__examenes__","12012/__super_guia__","12012/__tag__/primer_parcial","12005/ejercicios/guia_de_ejercicios/resolucion.md"]) {
    await page.goto(`${base}#/${hash}`);
    await page.waitForFunction(() => document.querySelector("#viewport")?.innerText.trim().length > 120);
    check(await page.locator("#viewport").evaluate(el => el.scrollWidth <= el.clientWidth + 1), `Overflow: ${hash}`);
    checks.push(`route ${hash}`);
  }
  await page.goto(`${base}#/12001/${source}`);
  await page.locator("#viewport > .reader").waitFor();
  await page.locator("#read-aloud-toggle").click();
  await page.waitForFunction(() => window.__qaAudio.some(a => !a.paused && a.readyState >= 2), {timeout:30000});
  await page.locator("#read-aloud-expand").click();
  await page.locator("#read-aloud-practice").check();
  await page.locator("#read-aloud-practice-frequency").selectOption("1");
  await page.evaluate(() => {const audio=window.__qaAudio.findLast(a=>a.getAttribute("src"));audio.currentTime=audio.duration-.08;});
  await page.locator("#read-aloud-practice-prompt").waitFor({state:"visible"});
  check(await page.evaluate(()=>window.__qaAudio.every(a=>a.paused)),"Audio must pause at a practice boundary");
  checks.push("opt-in practice pauses at a completed audio fragment");
  await page.locator("#read-aloud-practice-resume").click();
  await page.waitForFunction(()=>window.__qaAudio.some(a=>!a.paused&&a.currentTime<5));
  check(await page.locator("#read-aloud-practice-prompt").isHidden(),"Practice cue should clear on resume");
  checks.push("explicit continue resumes following fragment");
  await page.locator("#read-aloud-practice").uncheck();
  await page.locator("#read-aloud-playback").click();
  await page.waitForFunction(() => window.__qaAudio.filter(a => a.src).every(a => a.paused));
  const seek = async seconds => {
    await page.locator("#read-aloud-seek").evaluate((el, value) => {el.value = value; el.dispatchEvent(new Event("change", {bubbles:true}));}, String(seconds));
    await page.waitForFunction(() => document.querySelector("#read-aloud-player").getAttribute("aria-busy") === "false");
  };
  const inspect = () => page.evaluate(() => {
    const audio = window.__qaAudio.findLast(a => a.getAttribute("src"));
    const range = [...(CSS.highlights.get("read-aloud-word") || [])][0];
    return {time:audio?.currentTime, paused:audio?.paused, word:range?.toString(), connected:range?.startContainer.isConnected,
      block:range?.startContainer.parentElement.closest("p,li,h1,h2,h3,h4,td")?.textContent,
      scroll:document.querySelector("#viewport").scrollTop};
  });
  // Probe a word at an exact cached timestamp, not a proportional text position.
  const params = `repo=12001&path=${encodeURIComponent(source)}&part=0`;
  const alignment = await page.request.get(`${base}api/read-aloud-alignment?${params}`).then(r => r.json());
  const anchor = alignment.words.find(w => w.start > 40 && /^[a-záéíóúñ]{7,}$/i.test(w.word.trim()));
  check(anchor, "No QA anchor");
  await seek((anchor.start + anchor.end) / 2);
  await page.waitForFunction(() => CSS.highlights.get("read-aloud-word")?.size > 0);
  let position = await inspect();
  check(position.word.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase() === anchor.word.trim().normalize("NFD").replace(/\p{M}/gu,"").toLowerCase(), "Wrong word after seek");
  check(position.connected && position.paused, "Paused seek broke DOM anchoring or resumed playback");
  checks.push(`exact timestamp seek: ${position.word}`);
  const total = Number(await page.locator("#read-aloud-seek").getAttribute("max"));
  await seek(total - 20);
  await seek(15);
  position = await inspect();
  check(Math.abs(position.time - 15) < .25 && position.paused, "Cross-part backward seek drifted");
  checks.push("seek across parts forward/back while paused");
  await page.setViewportSize({width:390,height:844});
  check(await page.locator("#read-aloud-player").evaluate(el => {
    const rect = el.getBoundingClientRect(); return rect.left >= 0 && rect.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1;
  }), "Mobile floating player overflow");
  await page.setViewportSize({width:1280,height:900});
  checks.push("mobile player stays inside viewport");
  await page.locator("#read-aloud-seek").evaluate((el, end) => {
    for (const time of [end - 10, 5]) { el.value = time; el.dispatchEvent(new Event("change", {bubbles:true})); }
  }, total);
  await page.waitForFunction(() => document.querySelector("#read-aloud-player").getAttribute("aria-busy") === "false");
  check(Math.abs((await inspect()).time - 5) < .25, "Superseded seek overwrote latest request");
  checks.push("rapid successive seeks keep the latest target");
  await page.locator("#read-aloud-playback").click();
  await page.locator("#viewport").hover();
  await page.mouse.wheel(0, 1200);
  await page.locator("#read-aloud-follow").waitFor();
  await page.waitForTimeout(350);
  const scrolled = (await inspect()).scroll;
  await page.waitForTimeout(1000);
  check(Math.abs((await inspect()).scroll - scrolled) < 2, "Playback fought manual scroll");
  await page.locator("#read-aloud-follow").click();
  check(await page.locator("#read-aloud-follow").isHidden(), "Follow did not resume");
  checks.push("manual scroll independent; resume following");
  await page.locator("#read-aloud-playback").click();
  await seek(total);
  await page.locator("#read-aloud-playback").click();
  await page.waitForFunction(() => window.__qaAudio.some(a => !a.paused && a.currentTime < 5));
  checks.push("play after end restarts document");
  await page.locator("#concept-mode-toggle").click();
  await page.waitForTimeout(450);
  check(await page.evaluate(() => [...(CSS.highlights.get("read-aloud-word") || [])].every(r => r.startContainer.isConnected)), "Concept toggle detached highlights");
  await page.locator("#concept-mode-toggle").click();
  checks.push("concept DOM changes preserve connected audio ranges");
  await page.locator("#read-aloud-stop").click();
  check(await page.locator("#read-aloud-player").isHidden(), "Stop did not close player");
  check(await page.evaluate(() => window.__qaAudio.every(a => a.paused) && !CSS.highlights.has("read-aloud-word")), "Stop left audio or highlights active");
  await page.locator("#zen-mode-toggle").click();
  await page.waitForFunction(() => document.body.classList.contains("zen-mode"));
  check(await page.locator("#viewport > .reader").evaluate(el => el.getBoundingClientRect().width > 300), "Zen reader missing");
  await page.keyboard.press("Escape");
  checks.push("stop cleanup; zen entry and exit");
  await page.setViewportSize({width:390,height:844});
  await page.goto(`${base}#/12001`);
  await page.locator(".home-bookmark-list").waitFor();
  check(await page.locator("#viewport").evaluate(el => el.scrollWidth <= el.clientWidth + 1), "Mobile HOME overflow");
  checks.push("mobile HOME no horizontal overflow");
  await page.setViewportSize({width:1280,height:900});
  await page.unroute("**/api/**");
  check(!errors.length, `Browser errors: ${errors.join("; ")}`);
  return {checks, errors};
  } catch (error) {
    return {failure:error.message, checks, errors, url:page.url()};
  } finally {
    await page.unroute("**/api/**");
    await page.evaluate(async () => {window.ReadAloud?.stop(); if (document.fullscreenElement) await document.exitFullscreen();});
  }
}
