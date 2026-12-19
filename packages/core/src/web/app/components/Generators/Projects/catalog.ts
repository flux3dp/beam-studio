import { projects as decorCraft } from './DecorCraft/catalog';
import { projects as keepsakes } from './Keepsakes/catalog';
import { projects as learningDesk } from './LearningDesk/catalog';
import { projects as lettering } from './Lettering/catalog';
import { projects as market } from './Market/catalog';
import { project as cartons } from './Models/cartons/catalog';
import { project as houses } from './Models/houses/catalog';
import { project as organizer } from './Models/organizer/catalog';
import { project as vehicles } from './Models/vehicles/catalog';
import type { Copy, Project, ProjectId } from './types';
import { projects as workshop } from './Workshop/catalog';

export interface Family {
  id: string;
  ids: ProjectId[];
  summary: Copy;
  title: Copy;
}

export const families: Family[] = [
  {
    id: 'models',
    ids: ['G53', 'G54', 'G55', 'G56'],
    summary: ['Organizers, cartons, cars, houses', '分格盒、紙盒、車子與房子'],
    title: ['Models & boxes', '模型與盒子'],
  },
  {
    id: 'names',
    ids: ['G01', 'G02', 'G05', 'G11'],
    summary: ['Lettering, puzzles, plaques', '連體字、拼圖、門牌'],
    title: ['Names & signs', '姓名與招牌'],
  },
  {
    id: 'events',
    ids: ['G03', 'G06', 'G12', 'G13'],
    summary: ['Place cards, toppers, tickets', '席卡、蛋糕插牌、票券'],
    title: ['Weddings & events', '聚會與婚禮'],
  },
  {
    id: 'gifts',
    ids: ['G04', 'G08', 'G14', 'G15'],
    summary: ['Tags, keychains, frames', '名牌、鑰匙圈、相框'],
    title: ['Gifts & keepsakes', '隨身與紀念'],
  },
  {
    id: 'display',
    ids: ['G09', 'G10', 'G16', 'G17', 'G52'],
    summary: ['Boxes, stands, houses', '收納、展示架、小屋'],
    title: ['Storage & display', '收納與展示'],
  },
  {
    id: 'workshop',
    ids: ['G07', 'G18', 'G19', 'G20', 'G51'],
    summary: ['Jigs, gauges, rulers', '治具、試片、直尺'],
    title: ['Workshop tools', '工作室工具'],
  },
  {
    id: 'decor',
    ids: ['G21', 'G22', 'G23', 'G24', 'G25', 'G26'],
    summary: ['Clocks, vases, ornaments', '時鐘、花器、吊飾'],
    title: ['Home & decor', '居家佈置'],
  },
  {
    id: 'craft',
    ids: ['G27', 'G28', 'G29', 'G30', 'G31', 'G32'],
    summary: ['Earrings, looms, pendants', '耳環、編織板、吊墜'],
    title: ['Craft & jewelry', '手作與飾品'],
  },
  {
    id: 'shop',
    ids: ['G33', 'G34', 'G35', 'G36', 'G37', 'G38'],
    summary: ['Tags, gift cards, prices', '吊牌、禮卡、價目牌'],
    title: ['Shop & packaging', '商店與包裝'],
  },
  {
    id: 'play',
    ids: ['G39', 'G40', 'G41', 'G42', 'G43', 'G44'],
    summary: ['Games, puzzles, math', '桌遊、配對牌、數棒'],
    title: ['Play & learning', '遊戲與教具'],
  },
  {
    id: 'desk',
    ids: ['G45', 'G46', 'G47', 'G48', 'G49', 'G50'],
    summary: ['Paper, books, cables', '筆記本、書籤、理線'],
    title: ['Desk & stationery', '桌面與文具'],
  },
];

export const projects = [
  ...lettering,
  ...keepsakes,
  ...workshop,
  ...decorCraft,
  ...market,
  ...learningDesk,
  organizer,
  cartons,
  vehicles,
  houses,
];

const byId = new Map(projects.map((project) => [project.id, project]));

export const inFamily = (family: Family): Project[] => family.ids.map((id) => byId.get(id)!);

const normalize = (s: string) => s.normalize('NFKC').toLowerCase().trim();

export const matches = (query: string, ...labels: string[]) => {
  const index = normalize(labels.join(' '));

  return normalize(query)
    .split(/\s+/)
    .every((word) => index.includes(word));
};

export const searchProjects = (query: string): Project[] => {
  const input = normalize(query);
  const term = input.replace(/(?:\s+generator|\s*產生器)$/u, '').trim() || input;
  const rank = (project: Project) => {
    if (project.name.some((name) => normalize(name) === term)) return 2;

    return Number(matches(term, project.id, ...project.name));
  };

  return families
    .flatMap((family) =>
      inFamily(family).filter((p) => matches(term, p.id, ...p.name, ...p.description, p.keywords, ...family.title)),
    )
    .sort((a, b) => rank(b) - rank(a));
};
