// Assets view (the personal layer behind the sheet's Assets button).
//
// The sheet's Assets button opens this ephemeral view: it lists the held
// assets (and each deed), name linked out to the rules site, and gives each
// asset its own button. Tapping a button opens that asset's full ability text
// in a second ephemeral view (see buildAssetDetailView). The site stays the
// single source of truth; the bot echoes the generated catalog, which is kept
// in sync by regenerating lib/asset_catalog.js from the vault.

const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { cutMarkdown } = require('./format');
const siteLinks = require('./site_links');
const { getAsset, listAssets } = require('./asset_catalog');

// Discord limits.
const DESCRIPTION_LIMIT = 4096;
const LABEL_LIMIT = 80;
// A message holds at most 25 buttons across 5 rows. One slot is reserved for
// the Back button, so at most 24 asset buttons.
const MAX_ASSET_BUTTONS = 24;
// A single row holds at most 5 buttons.
const ROW_LIMIT = 5;

// Unlocked abilities are marked; locked ones are shown plainly (like the
// debility checkboxes on the edit view).
const UNLOCKED_MARK = '☑';
const LOCKED_MARK = '☐';

function clip(s, n) {
	const str = String(s ?? '');
	return str.length <= n ? str : str.slice(0, n - 1) + '…';
}

/** Slugify a category label for a custom id ('Social & Leadership' -> 'social-and-leadership'). */
function slugifyCategory(label) {
	return String(label ?? '')
		.toLowerCase()
		.replace(/&/g, 'and')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

/** Lay out buttons into rows of at most 5 (Discord's per-row limit). */
function buttonRows(buttons) {
	const rows = [];
	let row = new ActionRowBuilder();
	for (const b of buttons) {
		row.addComponents(b);
		if (row.components.length === ROW_LIMIT) {
			rows.push(row);
			row = new ActionRowBuilder();
		}
	}
	if (row.components.length) rows.push(row);
	return rows;
}

/** The character's held assets and deeds as one ordered list, type-tagged. */
function combinedAssets(record) {
	const assets = Array.isArray(record.assets) ? record.assets : [];
	const deeds = Array.isArray(record.deed_assets) ? record.deed_assets : [];
	return [
		...assets.map(a => ({ ...a, _type: a.type })),
		...deeds.map(a => ({ ...a, _type: 'deed' })),
	];
}

/** Resolve an asset's display label + site URL from the catalog. */
function assetLabel(asset) {
	const key = asset && asset.key ? String(asset.key) : null;
	const type = asset && (asset._type || asset.type);
	const cat = key ? getAsset(type, key) : null;
	const storedName = asset && asset.name ? String(asset.name) : (key || 'Unknown');
	const label = (cat && cat.name) || storedName;
	const url = siteLinks.assetUrl(type, key);
	return { label, url };
}

/**
 * Build the ephemeral Assets view for a character: a list of the held assets,
 * plus one button per asset. Returns { embeds, components } ready for editReply.
 */
function buildAssetsView(record) {
	const embed = new EmbedBuilder()
		.setTitle(`Assets: ${record.name}`)
		.setFooter({ text: 'Rules: rhune.xyz' });

	const combined = combinedAssets(record);

	if (!combined.length) {
		embed.setDescription('_No assets yet._');
	}
	else {
		const lines = combined.map(a => {
			const { label, url } = assetLabel(a);
			return url ? `• [${label}](${url})` : `• ${label}`;
		});
		embed.setDescription(cutMarkdown(lines.join('\n'), DESCRIPTION_LIMIT));
	}

	// One button per asset (capped so the Back button still fits), then Back.
	const capped = combined.slice(0, MAX_ASSET_BUTTONS);
	const rows = [];
	let row = new ActionRowBuilder();
	capped.forEach((a, i) => {
		const { label } = assetLabel(a);
		row.addComponents(
			new ButtonBuilder()
				.setCustomId(`rhune:asset:${record.id}:${i}`)
				.setLabel(clip(label, LABEL_LIMIT))
				.setStyle(ButtonStyle.Secondary),
		);
		if (row.components.length === 5) {
			rows.push(row);
			row = new ActionRowBuilder();
		}
	});
	row.addComponents(
		new ButtonBuilder()
			.setCustomId(`rhune:editdone:${record.id}`)
			.setLabel('Back to sheet')
			.setStyle(ButtonStyle.Primary),
	);
	rows.push(row);

	return { embeds: [embed], components: rows };
}

/**
 * Build the ephemeral detail view for one asset: its full ability text, each
 * ability headed by its name (marked unlocked/locked). Returns
 * { embeds, components } ready for editReply.
 */
function buildAssetDetailView(record, index) {
	const embed = new EmbedBuilder().setFooter({ text: 'Rules: rhune.xyz' });
	const row = new ActionRowBuilder().addComponents(
		new ButtonBuilder()
			.setCustomId(`rhune:assets:${record.id}`)
			.setLabel('Back to assets')
			.setStyle(ButtonStyle.Primary),
	);

	const combined = combinedAssets(record);
	const asset = combined[index];
	if (!asset) {
		embed.setTitle('Asset').setDescription('_That asset is no longer on this sheet._');
		return { embeds: [embed], components: [row] };
	}

	const key = asset.key ? String(asset.key) : null;
	const type = asset._type || asset.type;
	const cat = key ? getAsset(type, key) : null;
	const url = siteLinks.assetUrl(type, key);
	const { label } = assetLabel(asset);
	embed.setTitle(clip(label, 256));

	if (!cat) {
		const lead = url ? `[View on rhune.xyz](${url})\n\n` : '';
		embed.setDescription(`${lead}_No ability text found for this asset._`);
		return { embeds: [embed], components: [row] };
	}

	const unlocked = new Set(Array.isArray(asset.unlocked) ? asset.unlocked : []);
	const head = `_${cat.category || 'Asset'}_${url ? ` · [View on rhune.xyz](${url})` : ''}`;
	const blocks = (cat.abilities || []).map((ab, i) => {
		const mark = unlocked.has(i) ? UNLOCKED_MARK : LOCKED_MARK;
		return `**${mark} ${ab.name}**\n${ab.text}`;
	});
	embed.setDescription(cutMarkdown([head, '', blocks.join('\n\n')].join('\n'), DESCRIPTION_LIMIT));

	return { embeds: [embed], components: [row] };
}

/**
 * Build the "Add an asset" type picker: choose Paths, Companions, or Deeds.
 * Returns { embeds, components } ready for editReply.
 */
function buildAssetAddTypeView(record) {
	const embed = new EmbedBuilder()
		.setTitle('Add an asset')
		.setDescription('Paths are the archetype and skills. Companions are allies and beasts. Deeds are earned in play.')
		.setFooter({ text: 'Rules: rhune.xyz' });

	const row = new ActionRowBuilder().addComponents(
		new ButtonBuilder()
			.setCustomId(`rhune:assetadd:t:${record.id}:path`)
			.setLabel('Paths')
			.setStyle(ButtonStyle.Primary),
		new ButtonBuilder()
			.setCustomId(`rhune:assetadd:t:${record.id}:companion`)
			.setLabel('Companions')
			.setStyle(ButtonStyle.Primary),
		new ButtonBuilder()
			.setCustomId(`rhune:assetadd:t:${record.id}:deed`)
			.setLabel('Deeds')
			.setStyle(ButtonStyle.Primary),
		new ButtonBuilder()
			.setCustomId(`rhune:editassets:${record.id}`)
			.setLabel('Back to sheet')
			.setStyle(ButtonStyle.Secondary),
	);

	return { embeds: [embed], components: [row] };
}

/**
 * Build the picker for adding an asset. One builder covers both the Path
 * category picker and every item list:
 *   - path, no categorySlug: the category picker (grouped by catalog category)
 *   - path, categorySlug:    the paths in that category, as site links
 *   - companion | deed:      every item of that type, as site links
 * Returns { embeds, components } ready for editReply.
 */
function buildAssetAddPickView(record, type, categorySlug) {
	const embed = new EmbedBuilder().setFooter({ text: 'Rules: rhune.xyz' });
	const buttons = [];

	if (type === 'path' && !categorySlug) {
		// Category picker: group paths by catalog category, first-seen order.
		const order = [];
		const counts = new Map();
		for (const a of listAssets('path')) {
			const label = a.category || 'Other';
			if (!counts.has(label)) {
				order.push(label);
				counts.set(label, 0);
			}
			counts.set(label, counts.get(label) + 1);
		}

		embed.setTitle('Paths');
		const lines = order.map(label => {
			const n = counts.get(label);
			return `• ${label} (${n} path${n === 1 ? '' : 's'})`;
		});
		embed.setDescription(cutMarkdown('Pick a category.\n\n' + lines.join('\n'), DESCRIPTION_LIMIT));

		for (const label of order) {
			buttons.push(new ButtonBuilder()
				.setCustomId(`rhune:assetadd:c:${record.id}:${slugifyCategory(label)}`)
				.setLabel(clip(label, LABEL_LIMIT))
				.setStyle(ButtonStyle.Secondary));
		}
		buttons.push(new ButtonBuilder()
			.setCustomId(`rhune:assetadd:${record.id}`)
			.setLabel('Back')
			.setStyle(ButtonStyle.Primary));

		return { embeds: [embed], components: buttonRows(buttons) };
	}

	let items;
	let backId;
	if (type === 'path') {
		items = listAssets('path').filter(a => slugifyCategory(a.category) === categorySlug);
		embed.setTitle(clip((items[0] && items[0].category) || 'Paths', 256));
		backId = `rhune:assetadd:t:${record.id}:path`;
	}
	else {
		items = listAssets(type);
		embed.setTitle(type === 'deed' ? 'Deeds' : 'Companions');
		backId = `rhune:assetadd:${record.id}`;
	}

	const lines = items.map(a => {
		const url = siteLinks.assetUrl(type, a.key);
		return url ? `• [${a.name}](${url})` : `• ${a.name}`;
	});
	embed.setDescription(cutMarkdown(lines.join('\n') || '_Nothing here yet._', DESCRIPTION_LIMIT));

	for (const a of items) {
		buttons.push(new ButtonBuilder()
			.setCustomId(`rhune:assetadd:do:${record.id}:${type}:${a.key}`)
			.setLabel(clip(a.name, LABEL_LIMIT))
			.setStyle(ButtonStyle.Secondary));
	}
	buttons.push(new ButtonBuilder()
		.setCustomId(backId)
		.setLabel('Back')
		.setStyle(ButtonStyle.Primary));

	return { embeds: [embed], components: buttonRows(buttons) };
}

/**
 * Build the "Remove an asset" view: every held asset as a button that opens
 * the confirm step. Returns { embeds, components } ready for editReply.
 */
function buildAssetRemoveView(record) {
	const embed = new EmbedBuilder()
		.setTitle(`Remove an asset: ${record.name}`)
		.setDescription('Tap an asset to remove it from the sheet.')
		.setFooter({ text: 'Rules: rhune.xyz' });

	const combined = combinedAssets(record);
	if (!combined.length) {
		embed.setDescription('_No assets yet._');
	}

	const capped = combined.slice(0, MAX_ASSET_BUTTONS);
	const buttons = capped.map((a, i) => {
		const { label } = assetLabel(a);
		return new ButtonBuilder()
			.setCustomId(`rhune:assetrm:${record.id}:${i}`)
			.setLabel(clip(label, LABEL_LIMIT))
			.setStyle(ButtonStyle.Danger);
	});
	buttons.push(new ButtonBuilder()
		.setCustomId(`rhune:editassets:${record.id}`)
		.setLabel('Back')
		.setStyle(ButtonStyle.Primary));

	return { embeds: [embed], components: buttonRows(buttons) };
}

/**
 * Build the confirm step for removing one asset: a deliberate second tap.
 * Returns { embeds, components } ready for editReply.
 */
function buildAssetRemoveConfirmView(record, index) {
	const embed = new EmbedBuilder().setFooter({ text: 'Rules: rhune.xyz' });

	const combined = combinedAssets(record);
	const asset = combined[index];
	if (!asset) {
		embed.setTitle('Remove an asset').setDescription('_That asset is no longer on this sheet._');
		const backRow = new ActionRowBuilder().addComponents(
			new ButtonBuilder()
				.setCustomId(`rhune:editassets:${record.id}`)
				.setLabel('Back')
				.setStyle(ButtonStyle.Primary),
		);
		return { embeds: [embed], components: [backRow] };
	}

	const { label } = assetLabel(asset);
	embed.setTitle(clip(`Remove ${label}?`, 256));
	embed.setDescription('This drops the asset, and any unlocked abilities with it, from the sheet.');

	const row = new ActionRowBuilder().addComponents(
		new ButtonBuilder()
			.setCustomId(`rhune:assetrmdo:${record.id}:${index}`)
			.setLabel('Remove')
			.setStyle(ButtonStyle.Danger),
		new ButtonBuilder()
			.setCustomId(`rhune:editassetrm:${record.id}`)
			.setLabel('Cancel')
			.setStyle(ButtonStyle.Secondary),
	);

	return { embeds: [embed], components: [row] };
}

module.exports = {
	buildAssetsView,
	buildAssetDetailView,
	buildAssetAddTypeView,
	buildAssetAddPickView,
	buildAssetRemoveView,
	buildAssetRemoveConfirmView,
};
