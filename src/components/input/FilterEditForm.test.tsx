import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { FilterEditForm } from './FilterEditForm';

const mockUseNavigation = vi.fn();
const mockUseBoard = vi.fn();

vi.mock('@/components/hooks', () => ({
  useBoard: () => mockUseBoard(),
  useShare: () => null,
  useFilters: () => ({
    filters: [],
    eventPropertyFilters: [],
    sessionPropertyFilters: [],
  }),
  useMessages: () => ({
    t: (value: string) => value,
    labels: {
      fields: 'Fields',
      segments: 'Segments',
      cohorts: 'Cohorts',
      eventProperties: 'Event Properties',
      sessionData: 'Session Properties',
      reset: 'Reset',
      cancel: 'Cancel',
      apply: 'Apply',
    },
  }),
  useMobile: () => ({ isMobile: false }),
  useNavigation: () => mockUseNavigation(),
}));

vi.mock('@/components/input/FieldFilters', () => ({
  FieldFilters: () => <div>FieldFilters</div>,
}));

vi.mock('@/components/input/SegmentFilters', () => ({
  SegmentFilters: () => <div>SegmentFilters</div>,
}));

vi.mock('@/components/property-data/PropertyFilters', () => ({
  PropertyFilters: ({ source }: { source: string }) => <div>{`${source} PropertyFilters`}</div>,
}));

test.each([
  ['several websites', 'mixed', ['website:w1', 'website:w2'], false],
  ['a website and a pixel', 'mixed', ['website:w1', 'pixel:p1'], false],
  ['one website in every panel', 'mixed', ['website:w1', 'website:w1'], true],
  ['one selected website, with old panel ids', 'website', ['website:w1', 'website:w2'], true],
])(
  'offers segments and cohorts on a board only when they fit every panel: %s',
  (_, type, entities, visible) => {
    mockUseNavigation.mockReturnValue({ pathname: '/boards/test', query: {} });
    mockUseBoard.mockReturnValueOnce({
      board: {
        type,
        parameters: {
          rows: [
            {
              id: 'row-1',
              columns: entities.map((entity, index) => {
                const [entityType, entityId] = entity.split(':');
                return {
                  id: `column-${index}`,
                  component: { type: 'MetricsTable', entityType, entityId },
                };
              }),
            },
          ],
        },
      },
    });

    render(<FilterEditForm websiteId="w1" />);

    expect(screen.queryAllByRole('tab', { name: 'Segments' })).toHaveLength(visible ? 1 : 0);
    expect(screen.queryAllByRole('tab', { name: 'Cohorts' })).toHaveLength(visible ? 1 : 0);
    expect(screen.getByRole('tab', { name: 'Fields' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Session Properties' })).toBeInTheDocument();
  },
);

test('shows event and session property tabs on the events page', () => {
  mockUseNavigation.mockReturnValue({
    pathname: '/websites/test/events',
    query: {},
  });

  render(<FilterEditForm websiteId="test-website" />);

  expect(screen.getByRole('tab', { name: 'Event Properties' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Session Properties' })).toBeInTheDocument();
});

test('hides the event property tab outside the events page', () => {
  mockUseNavigation.mockReturnValue({
    pathname: '/websites/test/sessions',
    query: {},
  });

  render(<FilterEditForm websiteId="test-website" />);

  expect(screen.queryByRole('tab', { name: 'Event Properties' })).not.toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Session Properties' })).toBeInTheDocument();
});
