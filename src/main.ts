import { App, Plugin, PluginSettingTab, Setting } from 'obsidian';
import { parse, render, resolveTheme, type TitlePosition } from '@kilrkrow/flowscript';

interface FlowScriptSettings {
	theme: string;
	titlePosition: TitlePosition;
	transparentBackground: boolean;
}

const DEFAULT_SETTINGS: FlowScriptSettings = {
	theme: 'clean',
	titlePosition: 'top-left',
	transparentBackground: false,
};

let diagramCount = 0;

/**
 * Give each diagram its own marker and filter ids. The renderer reuses the same
 * ids in every SVG, so with several diagrams in one note the arrowheads would
 * otherwise all take their color from the first one.
 */
function scopeIds(svg: Element) {
	const prefix = `d${++diagramCount}-`;
	svg.querySelectorAll('defs [id]').forEach(el => { el.id = prefix + el.id; });
	for (const attr of ['marker-end', 'filter']) {
		svg.querySelectorAll(`[${attr}]`).forEach(el => {
			el.setAttribute(attr, (el.getAttribute(attr) ?? '').replace('url(#', `url(#${prefix}`));
		});
	}
}

export default class FlowScriptPlugin extends Plugin {
	settings: FlowScriptSettings;

	async onload() {
		await this.loadSettings();
		this.addSettingTab(new FlowScriptSettingTab(this.app, this));

		this.registerMarkdownCodeBlockProcessor('flow', (source, el) => {
			try {
				// @theme and @title-position in the block win over the plugin settings.
				const directives = new Set(parse(source).directives.map(d => d.key));
				const svg = render(source, {
					theme: directives.has('theme') ? undefined : resolveTheme(this.settings.theme),
					titlePosition: directives.has('title-position') ? undefined : this.settings.titlePosition,
				});
				el.innerHTML = svg;
				const svgEl = el.querySelector('svg');
				if (svgEl) {
					scopeIds(svgEl);
					svgEl.style.maxWidth = '100%';
					svgEl.style.height = 'auto';
					svgEl.style.display = 'block';
					svgEl.style.margin = '0 auto';
					if (this.settings.transparentBackground) {
						el.querySelector('svg > rect')?.remove();
					}
				}
			} catch (err) {
				const pre = el.createEl('pre', { cls: 'flowscript-error' });
				pre.textContent = err instanceof Error ? err.message : String(err);
			}
		});
	}

	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}

class FlowScriptSettingTab extends PluginSettingTab {
	plugin: FlowScriptPlugin;

	constructor(app: App, plugin: FlowScriptPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName('Theme')
			.setDesc('Visual theme for rendered diagrams. A block with its own @theme line uses that instead.')
			.addDropdown(drop => drop
				.addOption('clean', 'Clean (light)')
				.addOption('clean-dark', 'Clean (dark)')
				.addOption('indigo', 'Indigo (light)')
				.addOption('mono', 'Mono (black on white)')
				.addOption('blueprint', 'Blueprint (dark)')
				.setValue(this.plugin.settings.theme)
				.onChange(async (value) => {
					this.plugin.settings.theme = value;
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl)
			.setName('Title position')
			.setDesc('Where a diagram\'s title is drawn. A block with its own @title-position line uses that instead.')
			.addDropdown(drop => drop
				.addOption('top-left', 'Top left')
				.addOption('top-center', 'Top center')
				.addOption('top-right', 'Top right')
				.addOption('bottom-left', 'Bottom left')
				.addOption('bottom-right', 'Bottom right')
				.addOption('none', 'Hidden')
				.setValue(this.plugin.settings.titlePosition)
				.onChange(async (value) => {
					this.plugin.settings.titlePosition = value as TitlePosition;
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl)
			.setName('Transparent background')
			.setDesc('Remove the diagram background so it blends with your vault theme.')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.transparentBackground)
				.onChange(async (value) => {
					this.plugin.settings.transparentBackground = value;
					await this.plugin.saveSettings();
				})
			);
	}
}
