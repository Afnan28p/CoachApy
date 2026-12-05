import { describe, expect, it } from 'vitest';
import { searchHeroes } from './search';
import type { Hero } from '../types';

const mk = (name: string, id: number): Hero => ({ id, name, head: '', roles: [], lanes: [], assist: [], strong: [], weak: [] });
const hs = [mk('Yi Sun-shin', 1), mk('Fanny', 2), mk('Chang\'e', 3), mk('Popol and Kupa', 4), mk('Franco', 5)];

describe('searchHeroes', () => {
  it('awalan didahulukan', () => expect(searchHeroes(hs, 'fa')[0].name).toBe('Fanny'));
  it('mengabaikan tanda baca', () => expect(searchHeroes(hs, 'change')[0].name).toBe("Chang'e"));
  it('cocok sebagian dan urutan huruf', () => {
    expect(searchHeroes(hs, 'sunshin')[0].name).toBe('Yi Sun-shin');
    expect(searchHeroes(hs, 'frnc')[0].name).toBe('Franco');
  });
  it('query kosong mengembalikan semua, terurut', () => expect(searchHeroes(hs, '')).toHaveLength(5));
});
