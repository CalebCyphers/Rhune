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
const { getAsset } = require('./asset_catalog');

// Discord limits.
const DESCRIPTION_LIMIT = 4096;
const LABEL_LIMIT = 80;
// A message holds at most 25 buttons across 5 rows. One slot is reserved for
// the Back button, so at most 24 asset buttons.
const MAX_ASSET_BUTTONS = 24;

// Unlocked abilities are marked; locked ones are shown plainly (like the
// debility checkboxes on the edit view).
const UNLOCKED_MARK = '☑';
const LOCKED_MARK = '☐';

function clip(s, n) {
	const str = String(s ?? '');
	return str.length <= n ? str : str.slice(0, n - 1) + '…';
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

module.exports = { buildAssetsView, buildAssetDetailView };
