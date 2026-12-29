// The issuing country: its round flag, and the picker the document screen
// opens (a search field, the countries nearby, then all of them by name), as
// in @verifner/web. Flags are Circle Flags (MIT) on cdn.verifner.com, one
// small SVG each, fetched only for the rows on screen and kept for the
// session; when they are off or cannot load, the alpha-2 code in a disc.
import { useEffect, useMemo, useState } from 'react';
import {
  Dimensions,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SvgXml } from 'react-native-svg';
import {
  countryName,
  countryOf,
  NEARBY,
  searchCountries,
} from '../core/countries';
import { I } from './icons';
import { fontFor } from '../core/theme';
import { Label, Page, Txt, useFlow } from './kit';
import { Svg } from './Svg';

/** Where the round flags are, one `<alpha-2>.svg` each, as for @verifner/web. */
export const DEFAULT_FLAGS_URL = 'https://cdn.verifner.com/flags';

/** Resolved flags (null: none to show), and the fetches under way. */
const flagXml = new Map<string, string | null>();
const flagLoads = new Map<string, Promise<string | null>>();

function loadFlag(url: string): Promise<string | null> {
  let p = flagLoads.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.text() : null))
      .then((x) => (x && x.includes('<svg') ? x : null))
      .catch(() => null)
      .then((x) => {
        flagXml.set(url, x);
        return x;
      });
    flagLoads.set(url, p);
  }
  return p;
}

const flagUrl = (base: string | false, alpha2: string) =>
  base ? `${base.replace(/\/$/, '')}/${alpha2.toLowerCase()}.svg` : null;

export function Flag({
  code,
  base,
  size = 24,
  load = true,
}: {
  code: string;
  /** Base URL of the flags, or false for the code instead. */
  base: string | false;
  size?: number;
  /** Fetch the flag now; a row off screen waits. */
  load?: boolean;
}) {
  const { palette } = useFlow();
  const c = countryOf(code);
  const url = c ? flagUrl(base, c.alpha2) : null;
  const [xml, setXml] = useState<string | null | undefined>(
    url ? flagXml.get(url) : null
  );
  useEffect(() => {
    if (!url) return setXml(null);
    if (flagXml.has(url)) return setXml(flagXml.get(url));
    setXml(undefined);
    if (!load) return;
    let on = true;
    void loadFlag(url).then((x) => on && setXml(x));
    return () => {
      on = false;
    };
  }, [url, load]);
  const disc = {
    width: size,
    height: size,
    borderRadius: size / 2,
    backgroundColor: palette.surface,
    borderColor: palette.soft,
  };
  const badge = (
    <View style={[f.disc, disc]}>
      <Txt style={[f.code, { fontSize: size * 0.38, color: palette.mid }]}>
        {c?.alpha2 ?? code}
      </Txt>
    </View>
  );
  if (xml)
    return (
      <SvgXml
        xml={xml}
        width={size}
        height={size}
        fallback={badge}
        onError={() => undefined}
      />
    );
  // Loading: an empty disc of the same size, so the row does not jump.
  if (xml === undefined) return <View style={[f.disc, disc]} />;
  return badge;
}

const ROW = 52;
const LABEL = 40;

type Entry = { label: string } | { code: string };

/** The picker: the countries offered, found by name in either language or by code. */
export function CountryPicker({
  share,
  onBack,
  countries,
  current,
  flags,
  onPick,
}: {
  share: number;
  onBack?: (() => void) | undefined;
  countries: string[];
  current: string;
  flags: string | false;
  onPick: (code: string) => void;
}) {
  const { palette, lang, T, fonts } = useFlow();
  const [query, setQuery] = useState('');
  const entries = useMemo(() => {
    const rows: Entry[] = [];
    if (!query.trim()) {
      const near = NEARBY.filter((c) => countries.includes(c));
      if (near.length && countries.length > near.length + 4)
        rows.push(
          { label: T('countryNearby') },
          ...near.map((code) => ({ code })),
          { label: T('countryAll') }
        );
    }
    for (const code of searchCountries(countries, query, lang))
      rows.push({ code });
    return rows;
  }, [countries, query, lang, T]);
  const found = entries.some((e) => 'code' in e);

  // Which rows are on screen, to fetch only their flags.
  const [view, setView] = useState({
    top: 0,
    height: Dimensions.get('window').height,
  });
  const [listTop, setListTop] = useState(0);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement } = e.nativeEvent;
    setView({ top: contentOffset.y, height: layoutMeasurement.height });
  };
  const from = view.top - listTop - ROW * 4;
  const to = view.top - listTop + view.height + ROW * 8;

  let y = 0;
  const rows = entries.map((e, i) => {
    const at = y;
    if ('label' in e) {
      y += LABEL;
      return (
        <View key={`l${i}`} style={f.label}>
          <Label>{e.label}</Label>
        </View>
      );
    }
    y += ROW;
    const on = e.code === current;
    const name = countryName(e.code, lang);
    return (
      <Pressable
        key={`${i}-${e.code}`}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={name}
        onPress={() => onPick(e.code)}
        style={({ pressed }) => [
          f.row,
          pressed && { backgroundColor: palette.surface },
        ]}
      >
        <Flag code={e.code} base={flags} load={at + ROW >= from && at <= to} />
        <Txt style={[f.name, on && f.nameOn]} numberOfLines={1}>
          {name}
        </Txt>
        {on ? (
          <Svg xml={I.check} palette={palette} color={palette.acc} width={20} />
        ) : null}
      </Pressable>
    );
  });

  return (
    <Page
      share={share}
      onBack={onBack}
      title={T('countryTitle')}
      help={T('countryHelp')}
      onScroll={onScroll}
    >
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={T('countrySearch')}
        placeholderTextColor={palette.soft}
        accessibilityLabel={T('countrySearch')}
        autoCorrect={false}
        autoCapitalize="none"
        autoComplete="off"
        clearButtonMode="while-editing"
        returnKeyType="search"
        style={[
          f.search,
          {
            color: palette.text,
            backgroundColor: palette.surface,
            borderRadius: palette.radius === 4 ? 4 : 12,
          },
          fontFor(fonts, '400', false),
        ]}
      />
      <View
        onLayout={(e: LayoutChangeEvent) => setListTop(e.nativeEvent.layout.y)}
      >
        {rows}
        {found ? null : (
          <Txt style={[f.none, { color: palette.mid }]}>{T('countryNone')}</Txt>
        )}
      </View>
    </Page>
  );
}

const f = StyleSheet.create({
  disc: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  code: { fontWeight: '500', letterSpacing: 0.3 },
  row: {
    height: ROW,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 6,
    borderRadius: 10,
  },
  name: { flex: 1, fontSize: 16.5 },
  nameOn: { fontWeight: '500' },
  label: { height: LABEL, justifyContent: 'flex-end' },
  search: {
    marginTop: 20,
    marginBottom: 4,
    height: 48,
    paddingHorizontal: 16,
    fontSize: 16.5,
  },
  none: { marginTop: 16, fontSize: 15, lineHeight: 21 },
});
