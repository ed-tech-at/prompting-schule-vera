import { svelteTesting } from "@testing-library/svelte/vite";
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
    plugins: [sveltekit()],
    preview: {
        allowedHosts: ['prompting.schule', 'prompting.school'],
    },
    test: {
        reporters: ['default'],
        globals: true,
        coverage: {
            provider: 'v8',
            reporter: ["text", "json", "json-summary", "html"],
            include: ['src/**'],
            exclude: [
               '**/types/**',
               '**/constants/**',
           ],
        },
        projects: [{
            extends: "./vite.config.ts",
            plugins: [svelteTesting()],

            test: {
                name: "client",
                environment: "jsdom",
                clearMocks: true,
                include: ['src/**/*.svelte.{test,spec}.{js,ts}'],
                exclude: ['src/lib/server/**'],
                setupFiles: ['./vitest-setup-client.ts', './src/vitest/registerMatchers.js', './src/vitest/cleanupDom.js']
            }
        }, {
            extends: "./vite.config.ts",

            test: {
                name: "server",
                environment: "node",
                include: ['src/**/*.{test,spec}.{js,ts}'],
                exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
            }
        }]
    }
});