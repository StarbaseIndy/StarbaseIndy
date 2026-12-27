<!doctype html>
<html lang="en" data-last-updated="konopas.appcache">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="stylesheet" href="{{KONOPAS_ASSETS}}/skin/konopas.css">
  <link rel="icon" type="image/png" href="{{BRANDING}}/favicon.192.png">
  <title>SBI {{YEAR}} Program Guide</title>
</head>
<body>
<div id="top"></div>
<div id="load_disable"></div>
<div id="time"></div>
<div id="scroll"><a href="#top" id="scroll_link" data-txt>Scroll up</a></div>

<div id="banner">
  <div id="server_connect"></div>
  <h1><a href="#info" title="Starbase Indy {{YEAR}}">
    <img id="title-small" src="{{BRANDING}}/title.jpg" alt="Starbase Indy {{YEAR}}" style="width: 240px;">
    <img id="title" src="{{BRANDING}}/title.jpg" alt="Starbase Indy {{YEAR}}" style="width: 200px;">
  </a></h1>
  <ul id="tabs">
    <li id="tab_star"><a href="#star" data-txt>My Events</a></li>
    <li id="tab_prog"><a href="#" data-txt>Program</a><div id="day-sidebar" class="sub-side"></div></li>
    <li id="tab_part"><a href="#part" data-txt>People</a><div id="part-sidebar" class="sub-side"></div></li>
    <li id="tab_more01"><a href="#more01" data-txt>Vendors</a></li>
    <li id="tab_info"><a href="#info" data-txt>Info</a></li>
  </ul>
  <div id="refresh"><i class="refresh_icon"></i><span data-txt>Refresh data</span></div>
</div>

<main id="main">
  <div id="star_view" class="view"><div id="star_data"></div></div>
  <div id="prog_view" class="view">
    <div id="prog_filters" class="filters">
      <div id="prog_lists"></div>
      <form name="search" id="search">
        <input type="text" id="q" required data-txt="Search" data-txt-attr="placeholder">
        <div id="q_ctrl"><input type="submit" id="q_submit" data-txt="Go" data-txt-attr="value"></div>
        <div id="q_hint" class="hint"></div>
        <div id="filter_sum_wrap">
          <input type="reset" id="q_clear" data-txt="Clear all" data-txt-attr="value">
          <div id="filter_sum"></div>
        </div>
      </form>
    </div>
    <div id="day-narrow" class="sub-narrow"></div>
  </div>
  <div id="part_view" class="view">
    <div id="part-narrow" class="sub-narrow"></div>
    <ul id="part_names"></ul>
    <div id="part_info"></div>
  </div>
  <div id="info_view" class="view">
    <p>This is the program guide for <a href="https://starbaseindy.org/">Starbase Indy {{YEAR}}</a>, powered by <a href="https://github.com/eemeli/konopas">KonOpas</a>.</p>
    <div id="last-updated">Program and participant data were last updated <span></span>.</div>
    <!-- Add this year's dates, venue, map, QR code, and event information here. -->
  </div>
  <div id="more01_view" class="view info_view">
    <h1>Vendors</h1>
    <!-- Add this year's vendor guide here. -->
  </div>
  <div id="prog_ls" class="ls"><div class="ls_loading">Loading program data&hellip;</div></div>
</main>

<script src="data/program.js"></script>
<script src="data/people.js"></script>
<script src="{{KONOPAS_ASSETS}}/konopas.min.js"></script>
<script>
var konopas = new KonOpas({
  id: 'SBI{{YEAR}}',
  default_duration: 0,
  time_show_am_pm: true,
  show_all_days_by_default: true,
  use_server: false,
  cache_refresh_interval_mins: 10
});
konopas.set_program(program, { day: {}, area: {}, tag: {} });
konopas.set_people(people);
konopas.set_view();
</script>
</body>
</html>
