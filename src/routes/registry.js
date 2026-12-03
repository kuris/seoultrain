// Central route pack registry.
// 'scenic' preserves the original endless Hangang/golden-hour line 100% identically.
// 'line1-yongsan-singil' is the real Seoul Subway Line 1 Han River corridor.
import { ROUTE_LINE1_YONGSAN_SINGIL } from './line1-yongsan-singil/data.js';

export const ROUTE_SCENIC = {
  id: 'scenic',
  mode: 'scenic',
  name: '한강선 무한 주행',
  nameEn: 'Endless Scenic Mode',
  lineColor: '#d4a440',
  description: '한강철교와 서울 스카이라인을 지나는 기존 무한 시네마틱 노선',
};

export const ROUTES = [
  ROUTE_SCENIC,
  ROUTE_LINE1_YONGSAN_SINGIL,
];

export function getRoute(id) {
  if (!id || id === 'scenic') return ROUTE_SCENIC;
  return ROUTES.find((r) => r.id === id) || ROUTE_SCENIC;
}
