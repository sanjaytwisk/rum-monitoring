# RUM Monitoring

A self-hosted real user monitoring (RUM) tool. It collects performance data from real visitors' browsers, including custom server-side metrics sent through Server-Timing, and lets people explore that data in dashboards and comparisons.

## Language

### Collection

**Site**:
A website being monitored, on one or more hostnames. Its Page Views are collected under its own key and kept separate from every other Site's. It has a time zone, which sets where its days and weeks start for everyone who views it.
_Avoid_: project, app, domain, property

**Site key**:
The public, unguessable value a Site's Collector sends with every Beacon to say which Site it belongs to. Ingest accepts a Beacon only for a known Site key, from an `Origin` matching one of that Site's allowed hostname patterns (`shop.com`, or `*.shop.com` for its subdomains).
_Avoid_: API key, token, site id (the Site's internal id is never sent)

**Collector**:
The script a Site embeds to observe Page Views and send Beacons.
_Avoid_: snippet, tag, agent, LUX

**Page View**:
One visit to a page in a browser that the Collector actually saw: a full page load, a soft navigation, a bfcache restore, or a prerendered page once it's shown. A prerendered page that is never shown is not a Page View. Every Metric and Dimension belongs to a Page View.
_Avoid_: hit, pageload, event

**Beacon**:
One message from the Collector to the ingest endpoint, carrying all of a Page View's data known so far. A Page View can send several Beacons, and the latest one replaces the earlier ones.
_Avoid_: event, ping, request

**Navigation Type**:
How a Page View started: full load, reload, back/forward, bfcache restore, prerender, or soft navigation.

**Hard Navigation**:
A Page View whose Navigation Type is full load, reload or back/forward. Charts default to Hard Navigations, because bfcache restores, prerenders and soft navigations are much faster and would hide regressions.
_Avoid_: page load (ambiguous)

**Session**:
Page Views from one browser that are linked together, ending after 30 minutes of inactivity. A Page View only belongs to a Session if the visitor consented. A Session doesn't identify a person. Signing in to the dashboard is a sign-in, never a Session.
_Avoid_: visit, user

**Sampling Rate**:
The share of a Site's Page Views that are collected. It is recorded on each Page View so counts can be scaled back up. Sampling keeps or drops whole Sessions when there is a Session, otherwise each Page View on its own.

**Page Label**:
A name for a group of URLs that work the same way, such as "Product detail". A label the page sets itself always wins. Otherwise a Label Rule assigns it, and when the rules change, past Page Views are relabelled too.
_Avoid_: page group, page type, template

**Label Rule**:
A pattern on hostname and path that assigns a Page Label. Label Rules are checked in order and the first match wins.

### What gets measured

**Metric**:
A named number recorded on a Page View that you can calculate Statistics on, such as LCP or a `db` duration.
_Avoid_: measurement, KPI, custom metric

**Dimension**:
A named, low-variety attribute of a Page View that you filter or group by, such as browser, country, Page Label or A/B variant.
_Avoid_: attribute, tag, property

**Server-Timing Entry**:
One `name;dur;desc` item read from a response's `Server-Timing` header, kept as raw input until a Field Definition turns it into a Metric or Dimension.

**User Timing Mark**:
A named point in time or duration that the page records with `performance.mark()` or `performance.measure()`. It is raw input for a Metric.
_Avoid_: custom timer

**Custom Data**:
Key/value pairs the page sends through the Collector's API. They are raw input for a Metric or Dimension.
_Avoid_: custom fields, extra data

**Field Definition**:
Turns a Server-Timing Entry, User Timing Mark or Custom Data key into a Metric (with a unit) or a Dimension. It can be created after data for that input has started arriving. Built-in Metrics such as Web Vitals and Navigation Timing phases don't need one.
_Avoid_: mapping, custom data kind

### How it's analysed

**Statistic**:
How a Metric is summarised across many Page Views: p50, p75, p95, mean or count. p75 is the default.
_Avoid_: aggregate, measure

**Filter**:
A condition on one Dimension, such as device = mobile.

**Segment**:
A set of Filters that picks out a group of Page Views. It can be saved and named.
_Avoid_: cohort, audience

**Period**:
A time range, either relative to now ("last 7 days") or between two fixed dates. Saved Periods are relative unless chosen otherwise.
_Avoid_: date range, window

**Interval**:
The length of one time step in a time series Chart, such as an hour or a day. It is picked from the Period's length unless the Chart sets one.
_Avoid_: granularity, bucket, resolution

**Comparison**:
The same Chart evaluated side by side for two Segments, or for two Periods, always showing sample sizes.
_Avoid_: A/B (when meaning a Comparison), diff

**Chart**:
A visual of one or more Metrics under a Statistic, Segment and Period, shown as a time series, a distribution, or a breakdown by a Dimension.
_Avoid_: widget, panel, graph

**Dashboard**:
A named, ordered collection of Charts sharing a default Segment and Period. A Chart can override them.
_Avoid_: report, favorites, board

**Budget**:
A threshold on one Statistic of one Metric for a Segment, which is either within budget or over it.
_Avoid_: threshold (for the whole concept), monitor, SLO

**Alert**:
A notification sent when a Budget changes state.
_Avoid_: notification, alarm

### Access

**User**:
A person who can sign in to the dashboard. Every User has a Role and can see every Site.
_Avoid_: account, member (for the person)

**Sign-in**:
A User being signed in to the dashboard in one browser, from signing in with email and password until they sign out or it expires two weeks later. It is never called a Session, which belongs to visitors.
_Avoid_: session, login

**Role**:
What a User may change. An Admin manages Users, Sites, Label Rules, Field Definitions and retention. A Member creates Dashboards, Segments and Budgets.
