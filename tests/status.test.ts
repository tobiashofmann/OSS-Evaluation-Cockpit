// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { STATUS_ORDER } from '../src/core/status';

describe('STATUS_ORDER', () => {
  it('lists best status first and "none" last', () => {
    expect(STATUS_ORDER[0]).toBe('green');
    expect(STATUS_ORDER[STATUS_ORDER.length - 1]).toBe('none');
  });
});
