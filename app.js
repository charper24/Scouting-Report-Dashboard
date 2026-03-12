let DATA = null;
let opponentCache = {};

var TEAM_NAMES = {
  ARI: "Arizona Cardinals", ATL: "Atlanta Falcons", BAL: "Baltimore Ravens",
  BUF: "Buffalo Bills", CAR: "Carolina Panthers", CHI: "Chicago Bears",
  CIN: "Cincinnati Bengals", CLE: "Cleveland Browns", DAL: "Dallas Cowboys",
  DEN: "Denver Broncos", DET: "Detroit Lions", GB: "Green Bay Packers",
  HOU: "Houston Texans", IND: "Indianapolis Colts", JAX: "Jacksonville Jaguars",
  KC: "Kansas City Chiefs", LAC: "Los Angeles Chargers", LAR: "Los Angeles Rams",
  LV: "Las Vegas Raiders", MIA: "Miami Dolphins", MIN: "Minnesota Vikings",
  NE: "New England Patriots", NO: "New Orleans Saints", NYG: "New York Giants",
  NYJ: "New York Jets", PHI: "Philadelphia Eagles", PIT: "Pittsburgh Steelers",
  SEA: "Seattle Seahawks", SF: "San Francisco 49ers", TB: "Tampa Bay Buccaneers",
  TEN: "Tennessee Titans", WAS: "Washington Commanders"
};

function teamName(abbr) { return TEAM_NAMES[abbr] || abbr; }

function loadData() {
  document.getElementById("season-label").textContent = DATA.season + " Season \u2014 Week 18 Scouting Simulation";

  var sel = document.getElementById("team-select");
  for (var i = 0; i < DATA.teams.length; i++) {
    var opt = document.createElement("option");
    opt.value = DATA.teams[i];
    opt.textContent = teamName(DATA.teams[i]);
    sel.appendChild(opt);
  }

  var lastWeek = 0;
  for (var i = 0; i < DATA.schedule.length; i++) {
    if (DATA.schedule[i].week > lastWeek) lastWeek = DATA.schedule[i].week;
  }

  for (var t = 0; t < DATA.teams.length; t++) {
    var team = DATA.teams[t];
    var lastGame = null;
    for (var i = 0; i < DATA.schedule.length; i++) {
      var g = DATA.schedule[i];
      if (g.week === lastWeek && (g.home_team === team || g.away_team === team)) {
        lastGame = g;
        break;
      }
    }
    if (!lastGame) continue;

    var opponent = lastGame.home_team === team ? lastGame.away_team : lastGame.home_team;
    var isHome = lastGame.home_team === team;

    var teamWins = 0, teamLosses = 0;
    var oppWins = 0, oppLosses = 0;
    var oppAllGames = [];

    for (var i = 0; i < DATA.schedule.length; i++) {
      var g = DATA.schedule[i];
      if (g.week >= lastWeek) continue;

      if (g.home_team === team) {
        if (g.home_score > g.away_score) teamWins++;
        else if (g.home_score < g.away_score) teamLosses++;
      } else if (g.away_team === team) {
        if (g.away_score > g.home_score) teamWins++;
        else if (g.away_score < g.home_score) teamLosses++;
      }

      if (g.home_team === opponent || g.away_team === opponent) {
        var oppIsHome = g.home_team === opponent;
        var oppScore = oppIsHome ? g.home_score : g.away_score;
        var otherScore = oppIsHome ? g.away_score : g.home_score;
        var won = oppScore > otherScore;
        if (won) oppWins++; else oppLosses++;
        var vs = oppIsHome ? g.away_team : g.home_team;
        oppAllGames.push({ week: g.week, won: won, vs: vs, score: oppScore + "-" + otherScore, game_id: g.game_id });
      }
    }

    oppAllGames.sort(function(a, b) { return a.week - b.week; });
    var oppGameIds = oppAllGames.map(function(g) { return g.game_id; });
    var oppRecentGames = oppAllGames.slice(-5);

    var oppPtsFor = 0, oppPtsAgainst = 0, oppGameCount = oppAllGames.length;
    for (var i = 0; i < DATA.schedule.length; i++) {
      var g = DATA.schedule[i];
      if (g.week >= lastWeek) continue;
      if (g.home_team === opponent) { oppPtsFor += g.home_score; oppPtsAgainst += g.away_score; }
      else if (g.away_team === opponent) { oppPtsFor += g.away_score; oppPtsAgainst += g.home_score; }
    }

    opponentCache[team] = {
      opponent: opponent,
      oppGameIds: oppGameIds,
      isHome: isHome,
      gameday: lastGame.gameday,
      stadium: lastGame.stadium || "",
      lastWeek: lastWeek,
      teamRecord: teamWins + "-" + teamLosses,
      oppRecord: oppWins + "-" + oppLosses,
      oppRecentGames: oppRecentGames,
      oppPPG: oppGameCount > 0 ? (oppPtsFor / oppGameCount).toFixed(1) : "0",
      oppPtsAgainstPG: oppGameCount > 0 ? (oppPtsAgainst / oppGameCount).toFixed(1) : "0",
    };
  }

  sel.addEventListener("change", onTeamChange);
  document.getElementById("lookback-slider").addEventListener("input", function(e) {
    document.getElementById("lookback-value").textContent = e.target.value;
    updateDashboard();
  });

  var allInputs = document.querySelectorAll('input[name="down"], input[name="distance"], input[name="zone"], input[name="quarter"], input[name="situation"]');
  for (var i = 0; i < allInputs.length; i++) {
    allInputs[i].addEventListener("change", updateDashboard);
  }

  // "All" toggle buttons for multi-select groups (Down, Quarter)
  var allBtns = document.querySelectorAll('.filter-all-btn');
  for (var i = 0; i < allBtns.length; i++) {
    allBtns[i].addEventListener("click", function() {
      var group = this.getAttribute("data-group");
      var boxes = document.querySelectorAll('input[name="' + group + '"]');
      // If all are checked, uncheck all; otherwise check all
      var allChecked = true;
      for (var j = 0; j < boxes.length; j++) {
        if (!boxes[j].checked) { allChecked = false; break; }
      }
      for (var j = 0; j < boxes.length; j++) {
        boxes[j].checked = !allChecked;
      }
      // Ensure at least one stays checked
      if (allChecked) {
        boxes[0].checked = true;
      }
      updateDashboard();
    });
  }
}

function onTeamChange() {
  var team = document.getElementById("team-select").value;
  if (!team) {
    document.getElementById("dashboard").classList.add("hidden");
    document.getElementById("loading").classList.remove("hidden");
    document.getElementById("context-banner").style.display = "none";
    document.getElementById("matchup-banner").style.display = "none";
    document.getElementById("opp-profile").style.display = "none";
    document.getElementById("controls-bar").style.display = "none";
    return;
  }

  var ctx = opponentCache[team];
  if (!ctx) return;

  document.getElementById("context-banner").style.display = "flex";
  var banner = document.getElementById("matchup-banner");
  banner.style.display = "block";

  var homeSide, awaySide;
  if (ctx.isHome) {
    homeSide = '<div class="matchup-team"><div class="team-abbr">' + team + '</div><div class="team-name">' + teamName(team) + '</div><div class="team-record">' + ctx.teamRecord + '</div><div class="team-role">Your Team (Home)</div></div>';
    awaySide = '<div class="matchup-team"><div class="team-abbr">' + ctx.opponent + '</div><div class="team-name">' + teamName(ctx.opponent) + '</div><div class="team-record">' + ctx.oppRecord + '</div><div class="team-role">Opponent (Away)</div></div>';
  } else {
    homeSide = '<div class="matchup-team"><div class="team-abbr">' + ctx.opponent + '</div><div class="team-name">' + teamName(ctx.opponent) + '</div><div class="team-record">' + ctx.oppRecord + '</div><div class="team-role">Opponent (Home)</div></div>';
    awaySide = '<div class="matchup-team"><div class="team-abbr">' + team + '</div><div class="team-name">' + teamName(team) + '</div><div class="team-record">' + ctx.teamRecord + '</div><div class="team-role">Your Team (Away)</div></div>';
  }

  banner.innerHTML =
    '<div class="matchup-inner">' +
    awaySide +
    '<div class="matchup-vs">@ </div>' +
    homeSide +
    '<div class="matchup-meta">Week ' + ctx.lastWeek + ' \u00b7 ' + (ctx.gameday || "") + ' \u00b7 ' + ctx.stadium +
    '<br><span class="scouting-label">Scouting the ' + teamName(ctx.opponent) + ' Offense</span></div>' +
    '</div>';

  var profile = document.getElementById("opp-profile");
  profile.style.display = "block";
  var recentHtml = '<div class="opp-recent">';
  for (var i = 0; i < ctx.oppRecentGames.length; i++) {
    var rg = ctx.oppRecentGames[i];
    recentHtml += '<div class="opp-game-pip ' + (rg.won ? "pip-w" : "pip-l") + '" title="Wk ' + rg.week + ' vs ' + rg.vs + ' (' + rg.score + ')">' + (rg.won ? "W" : "L") + '</div>';
  }
  recentHtml += '</div>';

  profile.innerHTML =
    '<div class="opp-stats-row">' +
    '<div class="opp-stat"><strong>' + teamName(ctx.opponent) + '</strong> ' + ctx.oppRecord + '</div>' +
    '<div class="opp-stat">PPG: <strong>' + ctx.oppPPG + '</strong></div>' +
    '<div class="opp-stat">Opp PPG: <strong>' + ctx.oppPtsAgainstPG + '</strong></div>' +
    '<div class="opp-stat">Last 5: ' + recentHtml + '</div>' +
    '<div class="opp-stat">Games Available: <strong>' + ctx.oppGameIds.length + '</strong></div>' +
    '</div>';

  document.getElementById("controls-bar").style.display = "block";

  var slider = document.getElementById("lookback-slider");
  var maxGames = ctx.oppGameIds.length;
  slider.max = Math.min(maxGames, 16);
  if (parseInt(slider.value) > maxGames) {
    slider.value = Math.min(6, maxGames);
    document.getElementById("lookback-value").textContent = slider.value;
  }

  document.getElementById("loading").classList.add("hidden");
  document.getElementById("dashboard").classList.remove("hidden");
  updateDashboard();
}

function classifyPlay(p) {
  if (p.play_type === "run") return "run";
  if (p.air_yards != null && p.air_yards >= 10) return "long_pass";
  return "short_pass";
}

function getBaseOppPlays() {
  var team = document.getElementById("team-select").value;
  var ctx = opponentCache[team];
  if (!ctx) return { plays: [], opponent: "", lookbackCount: 0, weeksStr: "" };

  var lookback = parseInt(document.getElementById("lookback-slider").value);

  var qtrChecked = document.querySelectorAll('input[name="quarter"]:checked');
  var selectedQtrs = {};
  for (var i = 0; i < qtrChecked.length; i++) {
    selectedQtrs[parseFloat(qtrChecked[i].value)] = true;
  }

  var sitVal = document.querySelector('input[name="situation"]:checked').value;

  var lbIds = {};
  var startIdx = Math.max(0, ctx.oppGameIds.length - lookback);
  for (var i = startIdx; i < ctx.oppGameIds.length; i++) {
    lbIds[ctx.oppGameIds[i]] = true;
  }
  var lbCount = ctx.oppGameIds.length - startIdx;

  var plays = [];
  for (var i = 0; i < DATA.plays.length; i++) {
    var p = DATA.plays[i];
    if (p.posteam !== ctx.opponent) continue;
    if (!lbIds[p.game_id]) continue;
    if (p.down == null) continue;

    var qtr = p.qtr != null ? Math.round(p.qtr) : null;
    if (qtr == null || !selectedQtrs[qtr]) continue;

    var sd = p.score_differential;
    if (sitVal === "ahead" && (sd == null || sd <= 0)) continue;
    if (sitVal === "behind" && (sd == null || sd >= 0)) continue;
    if (sitVal === "close" && (sd == null || Math.abs(sd) > 7)) continue;

    plays.push(p);
  }

  var weekSet = {};
  for (var i = 0; i < plays.length; i++) {
    if (plays[i].week != null) weekSet[plays[i].week] = true;
  }
  var weeks = Object.keys(weekSet).map(Number).sort(function(a,b){return a-b;});
  var weeksStr = weeks.length > 0 ? "Weeks " + weeks[0] + "\u2013" + weeks[weeks.length-1] : "No games";

  return { plays: plays, opponent: ctx.opponent, lookbackCount: lbCount, weeksStr: weeksStr };
}

function applyScenarioFilters(plays) {
  var downChecked = document.querySelectorAll('input[name="down"]:checked');
  var selectedDowns = {};
  for (var i = 0; i < downChecked.length; i++) {
    selectedDowns[parseFloat(downChecked[i].value)] = true;
  }
  var distVal = document.querySelector('input[name="distance"]:checked').value;
  var zoneVal = document.querySelector('input[name="zone"]:checked').value;

  var result = [];
  for (var i = 0; i < plays.length; i++) {
    var p = plays[i];
    var down = Math.round(p.down);
    if (!selectedDowns[down]) continue;

    var ytg = p.ydstogo;
    if (distVal === "short" && (ytg == null || ytg < 1 || ytg > 3)) continue;
    if (distVal === "medium" && (ytg == null || ytg < 4 || ytg > 6)) continue;
    if (distVal === "long" && (ytg == null || ytg < 7 || ytg > 10)) continue;
    if (distVal === "vlong" && (ytg == null || ytg < 11)) continue;

    var yl = p.yardline_100;
    if (zoneVal === "own" && (yl == null || yl <= 50)) continue;
    if (zoneVal === "opp" && (yl == null || yl > 50)) continue;
    if (zoneVal === "redzone" && (yl == null || yl > 20)) continue;

    result.push(p);
  }
  return result;
}

function computeStats(plays) {
  var total = plays.length;
  var run = 0, shortPass = 0, longPass = 0;
  var runYds = 0, spYds = 0, lpYds = 0;
  var runSucc = 0, spSucc = 0, lpSucc = 0;
  var totalSucc = 0, totalYds = 0;

  for (var i = 0; i < plays.length; i++) {
    var cls = classifyPlay(plays[i]);
    var yds = plays[i].yards_gained || 0;
    var succ = plays[i].success != null && Math.round(plays[i].success) === 1;
    totalYds += yds;
    if (succ) totalSucc++;

    if (cls === "run") { run++; runYds += yds; if (succ) runSucc++; }
    else if (cls === "short_pass") { shortPass++; spYds += yds; if (succ) spSucc++; }
    else { longPass++; lpYds += yds; if (succ) lpSucc++; }
  }

  return {
    total: total, run: run, shortPass: shortPass, longPass: longPass,
    runPct: total > 0 ? run / total : 0,
    shortPassPct: total > 0 ? shortPass / total : 0,
    longPassPct: total > 0 ? longPass / total : 0,
    avgYards: total > 0 ? totalYds / total : 0,
    successRate: total > 0 ? totalSucc / total : 0,
    runAvgYds: run > 0 ? runYds / run : 0,
    spAvgYds: shortPass > 0 ? spYds / shortPass : 0,
    lpAvgYds: longPass > 0 ? lpYds / longPass : 0,
    runSuccRate: run > 0 ? runSucc / run : 0,
    spSuccRate: shortPass > 0 ? spSucc / shortPass : 0,
    lpSuccRate: longPass > 0 ? lpSucc / longPass : 0,
  };
}

function fmtPct(val) { return (val * 100).toFixed(1) + "%"; }

function updateCard(cardId, pctId, countId, subId, pct, count, total, avgYds, succRate, leagueAvgPct) {
  var card = document.getElementById(cardId);
  document.getElementById(pctId).textContent = total > 0 ? fmtPct(pct) : "\u2014";
  var countText = total > 0 ? count + " of " + total + " plays" : "";
  if (total > 0 && leagueAvgPct != null) {
    countText += ' <span class="league-avg">' + fmtPct(leagueAvgPct) + '</span>';
  }
  document.getElementById(countId).innerHTML = countText;
  document.getElementById(subId).textContent = count > 0
    ? "Avg " + avgYds.toFixed(1) + " yds | " + fmtPct(succRate) + " success"
    : "";

  if (pct >= 0.70 && total > 0) {
    card.classList.add("strong-tendency");
  } else {
    card.classList.remove("strong-tendency");
  }
}

function renderHBar(containerId, items, defaultColor) {
  var el = document.getElementById(containerId);
  if (!items.length || items[0].total === 0) {
    el.innerHTML = '<div style="color:var(--text-muted);font-size:0.9rem;">No data</div>';
    return;
  }
  var html = "";
  for (var i = 0; i < items.length; i++) {
    var pct = items[i].total > 0 ? items[i].value / items[i].total * 100 : 0;
    html += '<div class="h-bar-group">' +
      '<div class="h-bar-label"><span>' + items[i].label + '</span><span>' + Math.round(pct) + '% (' + items[i].value + ')</span></div>' +
      '<div class="h-bar-track"><div class="h-bar-fill" style="width:' + pct + '%;background:' + (items[i].color || defaultColor) + ';">' + (pct > 15 ? Math.round(pct) + "%" : "") + '</div></div></div>';
  }
  el.innerHTML = html;
}

function renderDirectionBar(containerId, plays, locationKey) {
  var container = document.getElementById(containerId);
  var left = 0, mid = 0, right = 0, counted = 0;

  for (var i = 0; i < plays.length; i++) {
    var loc = plays[i][locationKey];
    if (loc == null) continue;
    counted++;
    if (loc === "left") left++;
    else if (loc === "middle") mid++;
    else if (loc === "right") right++;
  }

  if (counted === 0) {
    container.innerHTML = '<div class="dir-bar-empty">No data</div>';
    return;
  }

  var lp = Math.round(left / counted * 100);
  var mp = Math.round(mid / counted * 100);
  var rp = Math.round(right / counted * 100);

  container.innerHTML =
    '<div class="dir-bar">' +
    '<div class="dir-segment dir-left" style="width:' + lp + '%">' + (lp > 8 ? "L " + lp + "%" : "") + '</div>' +
    '<div class="dir-segment dir-middle" style="width:' + mp + '%">' + (mp > 8 ? "M " + mp + "%" : "") + '</div>' +
    '<div class="dir-segment dir-right" style="width:' + rp + '%">' + (rp > 8 ? "R " + rp + "%" : "") + '</div>' +
    '</div>';
}

function renderKeyPlayers(plays) {
  var el = document.getElementById("key-players");
  var rushers = {}, passers = {}, receivers = {};

  for (var i = 0; i < plays.length; i++) {
    var p = plays[i];
    if (p.rusher_player_name) rushers[p.rusher_player_name] = (rushers[p.rusher_player_name] || 0) + 1;
    if (p.passer_player_name) passers[p.passer_player_name] = (passers[p.passer_player_name] || 0) + 1;
    if (p.receiver_player_name) receivers[p.receiver_player_name] = (receivers[p.receiver_player_name] || 0) + 1;
  }

  function topN(obj, n) {
    return Object.entries(obj).sort(function(a,b){return b[1]-a[1];}).slice(0, n);
  }

  var total = plays.length;
  var html = "";

  var topPassers = topN(passers, 2);
  if (topPassers.length > 0) {
    html += '<div style="margin-bottom:8px;"><strong style="font-family:var(--font-display);font-size:0.82rem;color:var(--text-secondary);text-transform:uppercase;letter-spacing:1px;">Passers:</strong> ';
    for (var i = 0; i < topPassers.length; i++) {
      html += '<span class="player-chip"><strong>' + topPassers[i][0] + '</strong><span class="pct">' + topPassers[i][1] + ' plays</span></span>';
    }
    html += '</div>';
  }

  var topRushers = topN(rushers, 4);
  if (topRushers.length > 0) {
    html += '<div style="margin-bottom:8px;"><strong style="font-family:var(--font-display);font-size:0.82rem;color:var(--text-secondary);text-transform:uppercase;letter-spacing:1px;">Rushers:</strong> ';
    for (var i = 0; i < topRushers.length; i++) {
      var rpct = total > 0 ? Math.round(topRushers[i][1] / total * 100) : 0;
      html += '<span class="player-chip"><strong>' + topRushers[i][0] + '</strong><span class="pct">' + topRushers[i][1] + ' (' + rpct + '%)</span></span>';
    }
    html += '</div>';
  }

  var topReceivers = topN(receivers, 5);
  if (topReceivers.length > 0) {
    html += '<div><strong style="font-family:var(--font-display);font-size:0.82rem;color:var(--text-secondary);text-transform:uppercase;letter-spacing:1px;">Targets:</strong> ';
    for (var i = 0; i < topReceivers.length; i++) {
      var tpct = total > 0 ? Math.round(topReceivers[i][1] / total * 100) : 0;
      html += '<span class="player-chip"><strong>' + topReceivers[i][0] + '</strong><span class="pct">' + topReceivers[i][1] + ' (' + tpct + '%)</span></span>';
    }
    html += '</div>';
  }

  if (html === "") html = '<div style="color:var(--text-muted);font-size:0.9rem;">No player data for this scenario</div>';
  el.innerHTML = html;
}

function renderPlayLog(plays) {
  var tbody = document.getElementById("playlog-tbody");
  document.getElementById("playlog-count").textContent = "(" + plays.length + " plays)";

  var shown = plays.length > 300 ? plays.slice(0, 300) : plays;
  var downLabels = { 1: "1st", 2: "2nd", 3: "3rd", 4: "4th" };
  var html = "";

  for (var i = 0; i < shown.length; i++) {
    var p = shown[i];
    var down = p.down != null ? Math.round(p.down) : 0;
    var downStr = downLabels[down] || (down + "th");
    var ytg = p.ydstogo != null ? Math.round(p.ydstogo) : "?";

    var yl = p.yardline_100 != null ? Math.round(p.yardline_100) : null;
    var fieldPos = "\u2014";
    if (yl != null) {
      if (yl > 50) fieldPos = "Own " + (100 - yl);
      else if (yl === 50) fieldPos = "50";
      else fieldPos = "Opp " + yl;
    }

    var cls = classifyPlay(p);
    var typeLabel = cls === "run" ? "Run" : cls === "short_pass" ? "Short Pass" : "Long Pass";
    var dir = p.play_type === "run" ? (p.run_location || "\u2014") : (p.pass_location || "\u2014");
    if (p.play_type === "run" && p.run_gap) dir += " " + p.run_gap;
    var formation = p.shotgun != null ? (Math.round(p.shotgun) === 1 ? "Shotgun" : "Under Ctr") : "\u2014";
    if (p.no_huddle != null && Math.round(p.no_huddle) === 1) formation += " (NH)";
    var pers = p.personnel || "\u2014";
    var yds = p.yards_gained != null ? Math.round(p.yards_gained) : "\u2014";
    var qtr = p.qtr != null ? "Q" + Math.round(p.qtr) : "\u2014";

    var player = "\u2014";
    if (p.play_type === "run" && p.rusher_player_name) player = p.rusher_player_name;
    else if (p.play_type === "pass" && p.passer_player_name) {
      player = p.passer_player_name;
      if (p.receiver_player_name) player += " \u2192 " + p.receiver_player_name;
    }

    var vs = p.defteam || "\u2014";

    var result = "";
    var resultClass = "";
    if (p.touchdown != null && Math.round(p.touchdown) === 1) { result = "TD"; resultClass = "td-td"; }
    else if (p.interception != null && Math.round(p.interception) === 1) { result = "INT"; resultClass = "td-fail"; }
    else if (p.fumble != null && Math.round(p.fumble) === 1) { result = "FUM"; resultClass = "td-fail"; }
    else if (p.sack != null && Math.round(p.sack) === 1) { result = "Sack"; resultClass = "td-fail"; }
    else if (p.first_down != null && Math.round(p.first_down) === 1) { result = "1st Down"; resultClass = "td-success"; }
    else if (p.complete_pass != null && Math.round(p.complete_pass) === 1) { result = "Complete"; }
    else if (p.play_type === "pass" && (p.complete_pass == null || Math.round(p.complete_pass) === 0) && !(p.sack != null && Math.round(p.sack) === 1)) { result = "Incomp"; }
    else { result = yds + " yds"; }

    html += "<tr>" +
      "<td>" + (p.week || "\u2014") + "</td>" +
      "<td>" + vs + "</td>" +
      "<td>" + qtr + "</td>" +
      "<td>" + downStr + " & " + ytg + "</td>" +
      "<td>" + fieldPos + "</td>" +
      "<td>" + formation + "</td>" +
      "<td>" + pers + "</td>" +
      "<td>" + typeLabel + "</td>" +
      "<td style='text-align:left;font-size:0.85rem;'>" + player + "</td>" +
      "<td>" + dir + "</td>" +
      "<td>" + yds + "</td>" +
      '<td class="' + resultClass + '">' + result + "</td>" +
      "</tr>";
  }

  if (plays.length === 0) {
    html = '<tr><td colspan="12" style="color:var(--text-muted);padding:24px;">No plays match this scenario. Try adjusting the filters above.</td></tr>';
  } else if (plays.length > 300) {
    html += '<tr><td colspan="12" style="color:var(--text-muted);padding:12px;">Showing first 300 of ' + plays.length + ' plays</td></tr>';
  }

  tbody.innerHTML = html;
}

function renderTendencyMatrix(basePlays) {
  var container = document.getElementById("tendency-matrix");
  var distBuckets = [
    { key: "short", label: "Short (1-3)", min: 1, max: 3 },
    { key: "med", label: "Med (4-6)", min: 4, max: 6 },
    { key: "long", label: "Long (7-10)", min: 7, max: 10 },
    { key: "vlong", label: "11+", min: 11, max: 99 }
  ];
  var downLabels = { 1: "1st Down", 2: "2nd Down", 3: "3rd Down", 4: "4th Down" };

  // Bucket plays by down × distance
  var cells = {};
  for (var d = 1; d <= 4; d++) {
    for (var b = 0; b < distBuckets.length; b++) {
      cells[d + "-" + distBuckets[b].key] = { run: 0, pass: 0, total: 0, succ: 0 };
    }
  }

  for (var i = 0; i < basePlays.length; i++) {
    var p = basePlays[i];
    if (p.down == null || p.ydstogo == null) continue;
    var down = Math.round(p.down);
    if (down < 1 || down > 4) continue;
    var ytg = Math.round(p.ydstogo);

    var bucketKey = null;
    for (var b = 0; b < distBuckets.length; b++) {
      if (ytg >= distBuckets[b].min && ytg <= distBuckets[b].max) {
        bucketKey = distBuckets[b].key;
        break;
      }
    }
    if (!bucketKey) continue;

    var cell = cells[down + "-" + bucketKey];
    cell.total++;
    if (p.play_type === "run") cell.run++;
    else cell.pass++;
    if (p.success != null && Math.round(p.success) === 1) cell.succ++;
  }

  // Build grid HTML
  var html = '<div class="heatmap-grid">';
  // Header row
  html += '<div class="heatmap-header"></div>';
  for (var b = 0; b < distBuckets.length; b++) {
    html += '<div class="heatmap-header">' + distBuckets[b].label + '</div>';
  }

  // Data rows
  for (var d = 1; d <= 4; d++) {
    html += '<div class="heatmap-row-label">' + downLabels[d] + '</div>';
    for (var b = 0; b < distBuckets.length; b++) {
      var cell = cells[d + "-" + distBuckets[b].key];
      if (cell.total < 2) {
        html += '<div class="heatmap-cell cell-empty"><div class="cell-run-pct">' + (cell.total === 0 ? '—' : cell.total + ' play') + '</div></div>';
        continue;
      }

      var runPct = cell.run / cell.total;
      var succRate = cell.total > 0 ? cell.succ / cell.total : 0;

      // Color: blue (run-heavy) → neutral → orange (pass-heavy)
      // runPct=1 → pure blue, runPct=0 → pure orange, runPct=0.5 → neutral
      var r, g, b2;
      if (runPct >= 0.5) {
        // blue side: interpolate from neutral to blue
        var t = (runPct - 0.5) * 2; // 0 at 50%, 1 at 100%
        r = Math.round(226 - t * 189); // 226 → 37
        g = Math.round(232 - t * 133); // 232 → 99
        b2 = Math.round(240 - t * 5);  // 240 → 235
      } else {
        // orange side: interpolate from neutral to orange
        var t = (0.5 - runPct) * 2; // 0 at 50%, 1 at 0%
        r = Math.round(226 + t * 8);   // 226 → 234
        g = Math.round(232 - t * 144);  // 232 → 88
        b2 = Math.round(240 - t * 228); // 240 → 12
      }

      var bgColor = 'rgb(' + r + ',' + g + ',' + b2 + ')';
      // Text color: dark on light backgrounds, white on saturated
      var lum = (r * 0.299 + g * 0.587 + b2 * 0.114);
      var textColor = lum > 150 ? '#1a1d26' : '#ffffff';

      html += '<div class="heatmap-cell" style="background:' + bgColor + ';color:' + textColor + ';">' +
        '<div class="cell-label">' + (runPct > 0.5 ? 'RUN' : 'PASS') + '</div>' +
        '<div class="cell-run-pct">' + Math.round(runPct * 100) + '%</div>' +
        '<div class="cell-count">' + cell.total + ' plays</div>' +
        '<div class="cell-success">' + Math.round(succRate * 100) + '% success</div>' +
        '</div>';
    }
  }
  html += '</div>';

  // Legend
  html += '<div class="heatmap-legend">' +
    '<span>Run-Heavy</span>' +
    '<div class="heatmap-legend-bar"></div>' +
    '<span>Pass-Heavy</span>' +
    '</div>';

  container.innerHTML = html;
}

function updateDashboard() {
  var team = document.getElementById("team-select").value;
  if (!team) return;

  var base = getBaseOppPlays();
  var basePlays = base.plays;
  var filtered = applyScenarioFilters(basePlays);
  var stats = computeStats(filtered);

  var la = DATA.league_avg || {};
  var ctx = opponentCache[team];

  document.getElementById("context-banner").innerHTML =
    '<div class="context-title">Week ' + (ctx ? ctx.lastWeek : '') + ' <span>Opponent Offensive Scouting Report</span></div>' +
    '<div class="context-detail">Analyzing the <strong>' + teamName(base.opponent) + '</strong> offense across <strong>' + base.lookbackCount + '</strong> games (' + base.weeksStr + ') | <strong>' + stats.total + '</strong> plays match current filters</div>';

  document.getElementById("summary-line").innerHTML =
    stats.total > 0 ? "Avg <strong>" + stats.avgYards.toFixed(1) + "</strong> yds/play <span class=\"league-avg\">" + la.avg_yards + "</span>, <strong>" + fmtPct(stats.successRate) + "</strong> success rate <span class=\"league-avg\">" + fmtPct(la.success_rate) + "</span>" : "No plays match the current filters. Try adjusting your selections above.";

  renderTendencyMatrix(basePlays);

  updateCard("card-run", "pct-run", "count-run", "sub-run", stats.runPct, stats.run, stats.total, stats.runAvgYds, stats.runSuccRate, la.run_pct);
  updateCard("card-short-pass", "pct-short-pass", "count-short-pass", "sub-short-pass", stats.shortPassPct, stats.shortPass, stats.total, stats.spAvgYds, stats.spSuccRate, la.short_pass_pct);
  updateCard("card-long-pass", "pct-long-pass", "count-long-pass", "sub-long-pass", stats.longPassPct, stats.longPass, stats.total, stats.lpAvgYds, stats.lpSuccRate, la.long_pass_pct);

  renderHBar("success-bars", [
    { label: "Run", value: Math.round(stats.runSuccRate * stats.run), total: stats.run, color: "#3b82f6" },
    { label: "Short Pass", value: Math.round(stats.spSuccRate * stats.shortPass), total: stats.shortPass, color: "#10b981" },
    { label: "Long Pass", value: Math.round(stats.lpSuccRate * stats.longPass), total: stats.longPass, color: "#f59e0b" },
  ], "#3b82f6");

  var sgCount = 0, ucCount = 0;
  for (var i = 0; i < filtered.length; i++) {
    if (filtered[i].shotgun != null) {
      if (Math.round(filtered[i].shotgun) === 1) sgCount++;
      else ucCount++;
    }
  }
  renderHBar("formation-bars", [
    { label: "Shotgun", value: sgCount, total: sgCount + ucCount, color: "#6366f1" },
    { label: "Under Center", value: ucCount, total: sgCount + ucCount, color: "#8b5cf6" },
  ], "#6366f1");

  var runs = [], passes = [];
  for (var i = 0; i < filtered.length; i++) {
    if (filtered[i].play_type === "run") runs.push(filtered[i]);
    else passes.push(filtered[i]);
  }
  renderDirectionBar("run-dir-bar", runs, "run_location");
  renderDirectionBar("pass-dir-bar", passes, "pass_location");

  var gapCounts = {};
  for (var i = 0; i < runs.length; i++) {
    var g = runs[i].run_gap;
    var loc = runs[i].run_location;
    if (g && loc) {
      var key = loc + " " + g;
      gapCounts[key] = (gapCounts[key] || 0) + 1;
    }
  }
  var gapEntries = Object.entries(gapCounts).sort(function(a,b){return b[1]-a[1];});
  var gapHtml = "";
  if (gapEntries.length > 0) {
    var gapTotal = runs.length;
    for (var i = 0; i < Math.min(gapEntries.length, 4); i++) {
      gapHtml += '<span class="player-chip"><strong>' + gapEntries[i][0] + '</strong><span class="pct"> ' + gapEntries[i][1] + ' (' + Math.round(gapEntries[i][1]/gapTotal*100) + '%)</span></span>';
    }
  }
  document.getElementById("run-gap-detail").innerHTML = gapHtml ? '<div style="font-family:var(--font-display);font-size:0.82rem;color:var(--text-secondary);margin-bottom:6px;text-transform:uppercase;letter-spacing:1px;font-weight:700;">Top Run Gaps</div>' + gapHtml : "";

  var shortP = 0, deepP = 0;
  for (var i = 0; i < passes.length; i++) {
    if (passes[i].pass_length === "short") shortP++;
    else if (passes[i].pass_length === "deep") deepP++;
  }
  var pdHtml = "";
  if (shortP + deepP > 0) {
    pdHtml = '<div style="font-family:var(--font-display);font-size:0.82rem;color:var(--text-secondary);margin-bottom:6px;text-transform:uppercase;letter-spacing:1px;font-weight:700;">Pass Depth</div>' +
      '<span class="player-chip"><strong>Short</strong><span class="pct"> ' + shortP + ' (' + Math.round(shortP/(shortP+deepP)*100) + '%)</span></span>' +
      '<span class="player-chip"><strong>Deep</strong><span class="pct"> ' + deepP + ' (' + Math.round(deepP/(shortP+deepP)*100) + '%)</span></span>';
  }
  document.getElementById("pass-depth-detail").innerHTML = pdHtml;

  var nhCount = 0, scramCount = 0;
  for (var i = 0; i < filtered.length; i++) {
    if (filtered[i].no_huddle != null && Math.round(filtered[i].no_huddle) === 1) nhCount++;
    if (filtered[i].qb_scramble != null && Math.round(filtered[i].qb_scramble) === 1) scramCount++;
  }
  var tempoEl = document.getElementById("tempo-stats");
  if (stats.total > 0) {
    var nhPct = Math.round(nhCount / stats.total * 100);
    var passTotal = stats.shortPass + stats.longPass;
    var scramPct = passTotal > 0 ? Math.round(scramCount / passTotal * 100) : 0;
    var laAvg = DATA.league_avg || {};
    var nhAvgHtml = laAvg.no_huddle_pct ? '<div class="tempo-detail"><span class="league-avg">' + Math.round(laAvg.no_huddle_pct * 100) + '%</span></div>' : '';
    tempoEl.innerHTML =
      '<div class="tempo-row">' +
      '<div class="tempo-card"><div class="tempo-val">' + nhPct + '%</div><div class="tempo-info"><strong>No-Huddle Rate</strong>' + nhCount + ' of ' + stats.total + ' plays run without huddling' + nhAvgHtml + '</div></div>' +
      '<div class="tempo-card"><div class="tempo-val">' + scramPct + '%</div><div class="tempo-info"><strong>QB Scramble Rate</strong>' + scramCount + ' of ' + passTotal + ' dropbacks where the QB ran instead of throwing</div></div>' +
      '</div>';
  } else {
    tempoEl.innerHTML = '<div style="color:var(--text-muted);font-size:0.9rem;">No data</div>';
  }

  var personnelPanel = document.getElementById("personnel-panel");
  var persGroups = {};
  for (var i = 0; i < filtered.length; i++) {
    var pg = filtered[i].personnel;
    if (pg) {
      if (!persGroups[pg]) persGroups[pg] = { total: 0, run: 0, shortPass: 0, longPass: 0, yds: 0, succ: 0 };
      persGroups[pg].total++;
      var cls = classifyPlay(filtered[i]);
      if (cls === "run") persGroups[pg].run++;
      else if (cls === "short_pass") persGroups[pg].shortPass++;
      else persGroups[pg].longPass++;
      persGroups[pg].yds += (filtered[i].yards_gained || 0);
      if (filtered[i].success != null && Math.round(filtered[i].success) === 1) persGroups[pg].succ++;
    }
  }
  var persNames = {"11":"1 RB, 1 TE, 3 WR","12":"1 RB, 2 TE, 2 WR","21":"2 RB, 1 TE, 2 WR","13":"1 RB, 3 TE, 1 WR","22":"2 RB, 2 TE, 1 WR","10":"1 RB, 0 TE, 4 WR","20":"2 RB, 0 TE, 3 WR","01":"0 RB, 1 TE, 4 WR","02":"0 RB, 2 TE, 3 WR","23":"2 RB, 3 TE, 0 WR"};
  var persKeys = Object.keys(persGroups).sort(function(a,b){ return persGroups[b].total - persGroups[a].total; });
  if (persKeys.length > 0 && stats.total > 0) {
    var pHtml = '<table class="personnel-table"><thead><tr><th>Package</th><th>Plays</th><th>Run %</th><th>Short Pass %</th><th>Long Pass %</th><th>Avg Yds</th><th>Success %</th></tr></thead><tbody>';
    for (var j = 0; j < Math.min(persKeys.length, 6); j++) {
      var k = persKeys[j];
      var g = persGroups[k];
      var usagePct = Math.round(g.total / stats.total * 100);
      var rPct = g.total > 0 ? Math.round(g.run / g.total * 100) : 0;
      var spPct = g.total > 0 ? Math.round(g.shortPass / g.total * 100) : 0;
      var lpPct = g.total > 0 ? Math.round(g.longPass / g.total * 100) : 0;
      var avgY = g.total > 0 ? (g.yds / g.total).toFixed(1) : "0.0";
      var sPct = g.total > 0 ? Math.round(g.succ / g.total * 100) : 0;
      var highlight70 = function(val) { return val >= 70 ? ' class="highlight"' : ''; };
      pHtml += '<tr><td>' + k + ' <span class="personnel-desc">' + (persNames[k] || "") + '</span></td>' +
        '<td>' + g.total + ' (' + usagePct + '%)</td>' +
        '<td' + highlight70(rPct) + '>' + rPct + '%</td>' +
        '<td' + highlight70(spPct) + '>' + spPct + '%</td>' +
        '<td' + highlight70(lpPct) + '>' + lpPct + '%</td>' +
        '<td>' + avgY + '</td><td>' + sPct + '%</td></tr>';
    }
    pHtml += '</tbody></table>';
    personnelPanel.innerHTML = pHtml;
  } else {
    personnelPanel.innerHTML = '<div style="color:var(--text-muted);font-size:0.9rem;">No personnel data</div>';
  }

  renderKeyPlayers(filtered);

  var breakdownTbody = document.getElementById("breakdown-tbody");
  var breakdownHtml = "";
  var downLabels = { 1: "1st", 2: "2nd", 3: "3rd", 4: "4th" };

  for (var d = 1; d <= 4; d++) {
    var downPlays = [];
    for (var i = 0; i < filtered.length; i++) {
      if (filtered[i].down != null && Math.round(filtered[i].down) === d) downPlays.push(filtered[i]);
    }
    if (downPlays.length === 0) continue;
    var ds = computeStats(downPlays);
    breakdownHtml += "<tr>" +
      "<td>" + downLabels[d] + "</td>" +
      "<td>" + ds.total + "</td>" +
      '<td class="' + (ds.runPct >= 0.70 ? "highlight" : "") + '">' + fmtPct(ds.runPct) + "</td>" +
      '<td class="' + (ds.shortPassPct >= 0.70 ? "highlight" : "") + '">' + fmtPct(ds.shortPassPct) + "</td>" +
      '<td class="' + (ds.longPassPct >= 0.70 ? "highlight" : "") + '">' + fmtPct(ds.longPassPct) + "</td>" +
      '<td>' + fmtPct(ds.successRate) + '</td>' +
      '<td>' + ds.avgYards.toFixed(1) + '</td>' +
      "</tr>";
  }
  if (stats.total === 0) {
    breakdownHtml = '<tr><td colspan="7" style="color:var(--text-muted);padding:24px;">No plays match this scenario</td></tr>';
  }
  breakdownTbody.innerHTML = breakdownHtml;

  renderPlayLog(filtered);
}

// Bootstrap: fetch data then initialize
fetch('scouting_data_new.json')
  .then(function(response) {
    if (!response.ok) throw new Error('Failed to load data: ' + response.status);
    return response.json();
  })
  .then(function(data) {
    DATA = data;
    loadData();
  })
  .catch(function(err) {
    document.getElementById("loading").innerHTML =
      '<div style="color:#e74c3c;padding:40px;text-align:center;">' +
      '<h3>Failed to load scouting data</h3>' +
      '<p>' + err.message + '</p>' +
      '<p style="font-size:0.85rem;color:#999;">Make sure scouting_data_new.json is in the same directory and you\'re serving via a web server (not file://).</p>' +
      '</div>';
  });
