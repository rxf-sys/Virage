import { describe, expect, it } from 'vitest';
import { makeVehicle } from '../test/mockApi';
import { type CommandGroup, searchCommands, vehicleCommands } from './commands';

const groups: CommandGroup[] = [
  vehicleCommands([makeVehicle()]),
  {
    title: 'Projekte',
    commands: [
      { id: 'a', label: 'Größere Bremse', detail: 'Golf', icon: 'projects', href: '/projects/a' },
      { id: 'b', label: 'Fahrwerk', detail: 'Golf', icon: 'projects', href: '/projects/b', hidden: true },
    ],
  },
];
const labels = (query: string) => searchCommands(groups, query).flatMap((g) => g.commands.map((c) => c.label));

describe('searchCommands', () => {
  it('shows the most important entries before anything is typed', () => {
    expect(labels(' ')).toHaveLength(2);
    expect(labels('')).toContain('Größere Bremse');
    expect(labels('')).not.toContain('Fahrwerk');
  });

  it('finds words in any order, in the name and in what it belongs to', () => {
    expect(labels('golf fahrwerk')).toEqual(['Fahrwerk']);
    expect(labels('tanken')).toEqual(['Wartung']);
  });

  it('ignores case, umlauts and ß', () => {
    expect(labels('GROSSERE')).toEqual(['Größere Bremse']);
    expect(labels('größere')).toEqual(['Größere Bremse']);
  });

  it('leaves out groups without a match', () => {
    expect(searchCommands(groups, 'fahrwerk').map((g) => g.title)).toEqual(['Projekte']);
    expect(searchCommands(groups, 'xyz')).toEqual([]);
  });
});
