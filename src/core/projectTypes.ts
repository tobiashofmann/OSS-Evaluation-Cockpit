// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/**
 * How a project is used (see ADR-013), decided by one question: does code of it end up in what we deliver?
 * `component`: yes, it becomes part of the product. `tooling`: no, but it is used to develop, build or run it.
 * `guidance`: neither, it gives rules or direction (guidelines, technology radar, governance, audit).
 */
export const PROJECT_TYPES = ['component', 'tooling', 'guidance'] as const;

/** One of {@link PROJECT_TYPES}. */
export type ProjectType = (typeof PROJECT_TYPES)[number];

/**
 * Whether a value is a known project type.
 * @param value anything, e.g. from a request body
 */
export function isProjectType(value: unknown): value is ProjectType {
  return (PROJECT_TYPES as readonly unknown[]).includes(value);
}

/**
 * Whether a rule applies to a project of the given type. A rule without `projectTypes` applies to all of them.
 * The priority of a rule does not depend on the type.
 * @param rule rule settings from the config
 * @param type type of the project; if unknown (data written before types existed) every rule applies
 */
export function appliesToProjectType(rule: { projectTypes?: readonly ProjectType[] }, type: ProjectType | undefined): boolean {
  return !rule.projectTypes || type === undefined || rule.projectTypes.includes(type);
}

/**
 * A project from the stored data, without a type this version does not know (for example the former `development`).
 * Such a project counts as untyped until the next evaluation.
 * @param project project data with an optional type
 * @returns the same object, or a copy without the unknown type
 */
export function withKnownType<T extends { type?: unknown }>(project: T): T {
  if (project.type === undefined || isProjectType(project.type)) return project;
  const copy = { ...project };
  delete copy.type;
  return copy;
}

/**
 * A rule from the stored data, without its `projectTypes` if one of them is unknown. The rule then applies to every
 * project until the next evaluation.
 * @param rule rule data with optional project types
 * @returns the same object, or a copy without `projectTypes`
 */
export function withKnownRuleTypes<T extends { projectTypes?: readonly unknown[] }>(rule: T): T {
  if (!rule.projectTypes || rule.projectTypes.every(isProjectType)) return rule;
  const copy = { ...rule };
  delete copy.projectTypes;
  return copy;
}
