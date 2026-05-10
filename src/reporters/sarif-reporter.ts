// SARIF Reporter — SARIF 2.1.0 output

import type { ScopeReport, SarifLog } from '../types.js';

/** Generate SARIF 2.1.0 output from a scope report */
export function generateSarif(report: ScopeReport): SarifLog {
  const rules = [
    {
      id: 'SG001',
      name: 'scope-corruption',
      shortDescription: { text: 'Change outside task scope (corruption)' },
      defaultConfiguration: { level: 'error' },
    },
    {
      id: 'SG002',
      name: 'scope-adjacent',
      shortDescription: { text: 'Change adjacent to task scope' },
      defaultConfiguration: { level: 'warning' },
    },
    {
      id: 'SG003',
      name: 'scope-drift',
      shortDescription: { text: 'Scope drift detected across commits' },
      defaultConfiguration: { level: 'warning' },
    },
  ];

  const results = [];

  for (const change of report.changes) {
    if (change.classification === 'corruption') {
      for (const hunk of change.hunks) {
        if (hunk.classification === 'corruption') {
          results.push({
            ruleId: 'SG001',
            level: 'error' as const,
            message: { text: `Out-of-scope modification: ${hunk.reason}` },
            locations: [{
              physicalLocation: {
                artifactLocation: { uri: change.filePath },
                region: { startLine: hunk.hunk.newStart },
              },
            }],
          });
        }
      }
    } else if (change.classification === 'adjacent') {
      results.push({
        ruleId: 'SG002',
        level: 'warning' as const,
        message: { text: `Adjacent change: ${change.reason}` },
        locations: [{
          physicalLocation: {
            artifactLocation: { uri: change.filePath },
          },
        }],
      });
    }
  }

  if (report.drift && report.drift.trend !== 'stable') {
    results.push({
      ruleId: 'SG003',
      level: 'warning' as const,
      message: { text: `Scope drift detected: ${report.drift.trend} (drift score: ${(report.drift.driftScore * 100).toFixed(0)}%)` },
      locations: [{
        physicalLocation: {
          artifactLocation: { uri: report.changes[0]?.filePath ?? 'unknown' },
        },
      }],
    });
  }

  return {
    $schema: 'https://raw.githubusercontent.com/oasis-tcs/sarif-spec/main/sarif-2.1/schema/sarif-schema-2.1.0.json',
    version: '2.1.0',
    runs: [{
      tool: {
        driver: {
          name: 'ScopeGuard',
          version: '0.1.0',
          informationUri: 'https://github.com/phoenix-assistant/scope-guard',
          rules,
        },
      },
      results,
    }],
  };
}
