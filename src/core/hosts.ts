// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Platform } from './types';

/** Host of the public instance of each platform. */
export const PUBLIC_HOSTS: Readonly<Record<Platform, string>> = { github: 'github.com', gitlab: 'gitlab.com' };

/**
 * Web URL of the public instance.
 * @param platform hosting platform
 */
export const publicUrl = (platform: Platform): string => `https://${PUBLIC_HOSTS[platform]}`;

/**
 * Web URL of the instance a repository lives on, without a trailing slash.
 * @param platform hosting platform
 * @param baseUrl instance URL (`repos.json` -> `baseUrl`); the public instance if omitted
 */
export const webUrl = (platform: Platform, baseUrl?: string): string => (baseUrl ?? publicUrl(platform)).replace(/\/$/, '');
