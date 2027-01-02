#!/usr/bin/env node
// Generate lib/site_links.js from the Rhune rules vault.
//
// The bot links out to the public rules site (https://rhune.xyz). The site's
// URL scheme mirrors the vault: RULES/<path>.md -> /<path>.html. Rather than
// hand-maintain a list, this script reads the vault and emits a lookup module.
//
// The vault was re-founded on assets (Paths, Companions, Deeds); the old
// 02-playbooks layout is gone, so the playbook maps legitimately come out
// empty. Everything the asset model needs lives under RULES/assets/.
//
// Usage:  node scripts/gen-site-links.js [vaultRULESDir]
// Default vaultRULESDir: ../rhune-ttrpg/RULES  (relative to the repo root)

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const RULES = path.resolve(ROOT, process.argv[2] || path.join('..', 'rhune-ttrpg', 'RULES'));
const OUT = path.join(ROOT, 'lib', 'site_links.js');

const BASE = 'https://rhune.xyz';

// ---------------------------------------------------------------------------
// Helpers

function listDir(rel) {
	const abs = path.join(RULES, rel);
	if (!fs.existsSync(abs)) return [];
	return fs.readdirSync(abs)
		.filter((f) => f.endsWith('.md') && f !== '_index.md')
		.map((f) => path.posix.join(rel, f))
		.filter((p) => !EXCLUDE.has(p))
		.sort();
}

// Files kept in the vault but not published on the site, so the bot must not
// link to them. Keep in sync with the website's build.js EXCLUDE.
const EXCLUDE = new Set([
	'04-world/holding-creation.md',
]);

function h1(src) {
	const m = String(src || '').match(/^#\s+(.+?)\s*$/m);
	return m ? m[1].replace(/\*\*/g, '').trim() : null;
}

function read(rel) {
	try { return fs.readFileSync(path.join(RULES, rel), 'utf8'); }
	catch { return ''; }
}

// A forgiving lookup key: lowercase, drop punctuation, collapse spaces.
function norm(s) {
	return String(s).toLowerCase()
		.replace(/&/g, 'and')
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();
}

// Title-case a vault H1 (which is often ALL CAPS) the way the bot's move
// names read: "CLASH" -> "Clash", "DEATH'S DOOR" -> "Death's Door".
function titleCase(name) {
	return String(name).split(' ').map((w) => {
		if (/^[A-Z][A-Z'&/.-]*$/.test(w)) return w[0] + w.slice(1).toLowerCase();
		return w;
	}).join(' ');
}

// ---------------------------------------------------------------------------
// Collect pages (current vault layout)

const groups = {
	coreMoves: listDir('moves'),
	inserts: listDir('inserts'),
	arcanaMinor: listDir('arcana/minor'),
	arcanaMajor: listDir('arcana/major'),
	gear: listDir('gear-and-coin'),
	setting: listDir('setting'),
	steading: listDir('03-homefront-keep'),
	world: listDir('04-world'),
	assetPaths: listDir('assets/paths'),
	assetCompanions: listDir('assets/followers'),
	assetDeeds: listDir('assets/deeds'),
};

const url = (rel) => `${BASE}/${rel.replace(/\.md$/, '.html')}`;

// ---------------------------------------------------------------------------
// Playbooks: the old 02-playbooks layout is gone. The bot's asset model has no
// playbooks, so these maps are emitted empty for backwards compatibility (any
// stale caller still resolves to null rather than throwing).

const playbookUrl = {};
const playbookAnchors = {};

// ---------------------------------------------------------------------------
// Moves: normalized name -> url (core moves only; playbook moves are gone).

const coreMoveUrl = {};
for (const rel of groups.coreMoves) {
	const name = titleCase(h1(read(rel)) || path.posix.basename(rel, '.md'));
	coreMoveUrl[norm(name)] = url(rel);
}

const playbookMoveUrl = {};
const playbookMoveAny = {};

// ---------------------------------------------------------------------------
// Inserts, arcana, gear, setting, steading, world — normalized title -> url.

function titleMap(files) {
	const map = {};
	for (const rel of files) {
		const name = h1(read(rel)) || path.posix.basename(rel, '.md');
		map[norm(name.replace(/^Insert:\s*/i, ''))] = url(rel);
	}
	return map;
}

const insertUrl = titleMap(groups.inserts);
const arcanaUrl = { ...titleMap(groups.arcanaMinor), ...titleMap(groups.arcanaMajor) };
const gearUrl = titleMap(groups.gear);
const settingUrl = titleMap(groups.setting);
const steadingUrl = titleMap(groups.steading);
const worldUrl = titleMap(groups.world);

// ---------------------------------------------------------------------------
// Assets (Paths, Companions, Deeds): catalog slug -> url.
//
// The asset catalog (lib/asset_catalog.js) keys assets by the vault file slug
// (e.g. "the-blademaster"), so we key these maps the same way. URL shape:
//   https://rhune.xyz/assets/{paths|companions|deeds}/{key}.html

function assetSlugMap(files) {
	const map = {};
	for (const rel of files) {
		const slug = path.posix.basename(rel, '.md');
		map[slug] = url(rel);
	}
	return map;
}

const ASSET_URL = {
	path: assetSlugMap(groups.assetPaths),
	companion: assetSlugMap(groups.assetCompanions),
	deed: assetSlugMap(groups.assetDeeds),
};

// ---------------------------------------------------------------------------
// Primer anchors (the core-moves list lives in HOW-TO-PLAY; traits now live
// in their own top-level page).

// NOTE: GitHub Pages is case-sensitive; the primer ships as HOW-TO-PLAY.html.
const HOW_TO_PLAY_URL = `${BASE}/HOW-TO-PLAY.html`;
// Traits moved out of the primer into RULES/traits.md -> /traits.html.
const TRAIT_LIST_URL = `${BASE}/traits.html`;
// The realm overview: what the realm is and what its numbers do. This is the
// target of the realm sheet's Rules ↗ button (not the sheet itself).
const REALM_RULES_URL = `${BASE}/03-homefront-keep/the-realm.html`;

// ---------------------------------------------------------------------------
// Emit

const j = (o) => JSON.stringify(o, null, '\t').replace(/"([^"\\]*)":/g, (m, k) => (/^[A-Za-z_$][\w$]*$/.test(k) ? `${k}:` : `"${k}":`));

const lines = [];
lines.push('/* eslint-disable */');
lines.push('// AUTO-GENERATED by scripts/gen-site-links.js — do not edit by hand.');
lines.push('// Source: rhune-ttrpg/RULES (regenerate with: node scripts/gen-site-links.js)');
lines.push('//');
lines.push('// Links from the bot out to the public rules site (https://rhune.xyz).');
lines.push('// URL scheme mirrors the vault: RULES/<path>.md -> /<path>.html.');
lines.push('');
lines.push(`const BASE = '${BASE}';`);
lines.push('');
lines.push(`const HOW_TO_PLAY_URL = '${HOW_TO_PLAY_URL}';`);
lines.push(`const TRAIT_LIST_URL = '${TRAIT_LIST_URL}';`);
lines.push(`const REALM_RULES_URL = '${REALM_RULES_URL}';`);
lines.push('');
lines.push(`const PLAYBOOK_URL = ${j(playbookUrl)};`);
lines.push('');
lines.push(`const PLAYBOOK_ANCHORS = ${j(playbookAnchors)};`);
lines.push('');
lines.push(`const CORE_MOVE_URL = ${j(coreMoveUrl)};`);
lines.push('');
lines.push(`const PLAYBOOK_MOVE_URL = ${j(playbookMoveUrl)};`);
lines.push('');
lines.push(`const PLAYBOOK_MOVE_ANY = ${j(playbookMoveAny)};`);
lines.push('');
lines.push(`const INSERT_URL = ${j(insertUrl)};`);
lines.push('');
lines.push(`const ARCANA_URL = ${j(arcanaUrl)};`);
lines.push('');
lines.push(`const GEAR_URL = ${j(gearUrl)};`);
lines.push('');
lines.push(`const SETTING_URL = ${j(settingUrl)};`);
lines.push('');
lines.push(`const STEADING_URL = ${j(steadingUrl)};`);
lines.push('');
lines.push(`const WORLD_URL = ${j(worldUrl)};`);
lines.push('');
lines.push(`const ASSET_URL = ${j(ASSET_URL)};`);
lines.push('');
lines.push('// ---------------------------------------------------------------------------');
lines.push('// Lookup helpers');
lines.push('');
lines.push('function normalizeName(s) {');
lines.push('\treturn String(s == null ? \'\' : s).toLowerCase()');
lines.push('\t\t.replace(/&/g, \'and\')');
lines.push('\t\t.replace(/[^a-z0-9]+/g, \' \')');
lines.push('\t\t.trim();');
lines.push('}');
lines.push('');
lines.push('/** Public site URL for a playbook (by bot key, e.g. "Fox"), or null. */');
lines.push('function playbookUrl(key) {');
lines.push('\treturn PLAYBOOK_URL[key] || null;');
lines.push('}');
lines.push('');
lines.push('/** Deep-link to a playbook background section, or the playbook page. */');
lines.push('function backgroundUrl(playbookKey, backgroundName) {');
lines.push('\tconst a = PLAYBOOK_ANCHORS[playbookKey];');
lines.push('\tif (a && a.backgrounds && a.backgrounds[backgroundName]) return a.backgrounds[backgroundName];');
lines.push('\treturn playbookUrl(playbookKey);');
lines.push('}');
lines.push('');
lines.push('/** Deep-link to a playbook instinct section, or the playbook page. */');
lines.push('function instinctUrl(playbookKey) {');
lines.push('\tconst a = PLAYBOOK_ANCHORS[playbookKey];');
lines.push('\treturn (a && a.instinct) || playbookUrl(playbookKey);');
lines.push('}');
lines.push('');
lines.push('/** Deep-link to a playbook moves section, or the playbook page. */');
lines.push('function playbookMovesUrl(playbookKey) {');
lines.push('\tconst a = PLAYBOOK_ANCHORS[playbookKey];');
lines.push('\treturn (a && a.moves) || playbookUrl(playbookKey);');
lines.push('}');
lines.push('');
lines.push('/** Site URL for a move. Prefers the playbook-scoped page when known. */');
lines.push('function moveUrl(name, playbookKey) {');
lines.push('\tconst n = normalizeName(name);');
lines.push('\tif (playbookKey && PLAYBOOK_MOVE_URL[`${playbookKey}::${n}`]) return PLAYBOOK_MOVE_URL[`${playbookKey}::${n}`];');
lines.push('\treturn CORE_MOVE_URL[n] || PLAYBOOK_MOVE_ANY[n] || null;');
lines.push('}');
lines.push('');
lines.push('/** Site URL for an asset (type: path|companion|deed; key: catalog slug), or null. */');
lines.push('function assetUrl(type, key) {');
lines.push('\tconst bucket = ASSET_URL[type];');
lines.push('\tif (!bucket || !key) return null;');
lines.push('\treturn bucket[key] || null;');
lines.push('}');
lines.push('');
lines.push('/** Site URL for a trait (the primer trait list), or null. */');
lines.push('function traitUrl(name) {');
lines.push('\treturn name ? TRAIT_LIST_URL : null;');
lines.push('}');
lines.push('');
lines.push('/** Site URL for an insert by name, or null. */');
lines.push('function insertUrlFor(name) { return INSERT_URL[normalizeName(name)] || null; }');
lines.push('/** Site URL for an arcanum by name, or null. */');
lines.push('function arcanaUrlFor(name) { return ARCANA_URL[normalizeName(name)] || null; }');
lines.push('/** Site URL for a gear/coin entry by name, or null. */');
lines.push('function gearUrlFor(name) { return GEAR_URL[normalizeName(name)] || null; }');
lines.push('');
lines.push('module.exports = {');
lines.push('\tBASE, HOW_TO_PLAY_URL, TRAIT_LIST_URL, REALM_RULES_URL,');
lines.push('\tPLAYBOOK_URL, PLAYBOOK_ANCHORS, CORE_MOVE_URL, PLAYBOOK_MOVE_URL, PLAYBOOK_MOVE_ANY,');
lines.push('\tINSERT_URL, ARCANA_URL, GEAR_URL, SETTING_URL, STEADING_URL, WORLD_URL, ASSET_URL,');
lines.push('\tnormalizeName, playbookUrl, backgroundUrl, instinctUrl, playbookMovesUrl, moveUrl, assetUrl, traitUrl,');
lines.push('\tinsertUrlFor, arcanaUrlFor, gearUrlFor,');
lines.push('};');
lines.push('');

fs.writeFileSync(OUT, lines.join('\n'), 'utf8');

// ---------------------------------------------------------------------------
// Report

const counts = Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.length]));
console.log('vault:', RULES);
console.log('pages:', JSON.stringify(counts));
console.log('playbookUrl keys:', Object.keys(playbookUrl).join(', ') || '(none)');
console.log('playbookAnchors keys:', Object.keys(playbookAnchors).join(', ') || '(none)');
console.log('core moves:', Object.keys(coreMoveUrl).length);
console.log('playbook moves:', Object.keys(playbookMoveUrl).length);
console.log('assets:', JSON.stringify(Object.fromEntries(Object.entries(ASSET_URL).map(([k, v]) => [k, Object.keys(v).length]))));
console.log('wrote', path.relative(ROOT, OUT));
