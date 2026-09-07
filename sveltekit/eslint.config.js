import prettier from 'eslint-config-prettier';
import path from 'node:path';
import js from '@eslint/js';
import svelte from 'eslint-plugin-svelte';
import { defineConfig, includeIgnoreFile } from 'eslint/config';
import globals from 'globals';
import ts from 'typescript-eslint';

const gitignorePath = path.resolve(import.meta.dirname, '.gitignore');

export default defineConfig(
	includeIgnoreFile(gitignorePath),
	js.configs.recommended,
	ts.configs.recommended,
	svelte.configs.recommended,
	prettier,
	svelte.configs.prettier,
	{
		languageOptions: { globals: { ...globals.browser, ...globals.node } },
		rules: {
			// typescript-eslint strongly recommend that you do not use the no-undef lint rule on TypeScript projects.
			// see: https://typescript-eslint.io/troubleshooting/faqs/eslint/#i-get-errors-from-the-no-undef-rule-about-global-variables-not-being-defined-even-though-there-are-no-typescript-errors
			'no-undef': 'off'
		}
	},
	{
		files: ['**/*.svelte', '**/*.svelte.ts', '**/*.svelte.js'],
		languageOptions: {
			parserOptions: {
				projectService: true,
				extraFileExtensions: ['.svelte'],
				parser: ts.parser
			}
		}
	},
	{
		// Ported verbatim from the React app's calc/data engine (see CLAUDE.md
		// "Calc Engine") — kept lint-parity with its original eslint config
		// (typescript-eslint "recommended" without the stricter type-checked
		// preset) rather than reworking working, tested calculation logic.
		files: ['src/lib/calc/**', 'src/lib/data/**', 'src/lib/workers/**'],
		rules: {
			'@typescript-eslint/no-explicit-any': 'off',
			'no-useless-assignment': 'off',
			'@typescript-eslint/no-unused-vars': 'off'
		}
	},
	{
		// Rune store classes always reassign Map/Set fields wholesale (see
		// persisted.svelte.ts + each store's setters) rather than mutating a
		// stored instance in place, so plain Map/Set already trigger
		// reactivity correctly — SvelteMap/SvelteSet buys nothing here.
		files: ['src/lib/stores/**'],
		rules: {
			'svelte/prefer-svelte-reactivity': 'off',
			'@typescript-eslint/no-explicit-any': 'off'
		}
	}
);
