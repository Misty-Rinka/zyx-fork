// Edit profile (09/12, Tyson's redesign "like Discord", approved mock): a page, not a sheet. On top the profile card
// exactly as Library shows it (cover, avatar, frame, card frame) so every change below is seen on the real thing; then
// the name, the cover image, the profile photo, the frame and the streak ring. Pictures, frame and ring apply at once;
// the name is saved with Save (the Name#tag pair must be free).
// Not here yet: the Workshop (shared banners / avatars) and ready-made colour banners — both need new data on the server.
// Look (unslop pass): one accent for "selected", hairlines, weights up to 700, spacing on the 4 pt grid.
import { FrostFill } from '../components/kit/FrostFill';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Image, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../components/T';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeProvider';
import { useT, type StringKey } from '../i18n';
import { useNav } from '../nav/Nav';
import { useAnimatedBack } from '../nav/SwipeBack';
import { useContentInsets } from '../components/FloatingDock';
import { useFrame as useScreen } from '../components/layout';
import { GlassFill, glassShadow } from '../components/Glass';
import { Tap } from '../components/Tap';
import { RingAvatar } from '../components/StreakAvatar';
import { ProfileHeroCard } from '../components/kit/ProfileHeroCard';
import { CoverCropper } from '../components/CoverCropper';
import { CenterMenu } from '../components/CenterMenu';
import { holdPortrait, releasePortrait } from '../data/images';
import { changeUsername, cleanUsername, currentAccount, USERNAME_RE } from '../data/auth';
import { checkNameTag, pickProfileImage, removeProfileImage, saveCroppedCover, updateProfile, useProfile, type ImageSlot, type PickedImage } from '../data/profile';
import { BORDERS, useStreak, wearBorder } from '../data/streak';
import { FRAMES_ON, hasCardFrame, ownedFrames, useFrame, wearFrame } from '../data/frames';

const NAME_MAX = 24;
const TAG_MAX = 20;
const COVER_H = 520; // the cover's crop shape, as in Library
const cleanTag = (v: string) => v.replace(/[^a-zA-Z0-9_À-ɏḀ-ỿ]/g, '').slice(0, TAG_MAX);

const SHOW_FRAMES_ROW = false;
export function EditProfileScreen() {
  const { theme } = useTheme();
  const t = useT();
  const { pop: popPage } = useNav();
  const goBack = useAnimatedBack() ?? popPage;
  const pad = useContentInsets();
  const { width, height } = useScreen();
  const profile = useProfile();
  const streak = useStreak();
  const frame = useFrame();
  const { text, textSecondary, accent, accentText, onAccent } = theme.colors;
  const dark = theme.colors.glassTint === 'dark';
  const initial = profile.name.slice(0, 1).toUpperCase();
  const line = dark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.1)';
  const tileBg = dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)';

  // ---- name
  const [name, setName] = useState(profile.name);
  const [tag, setTag] = useState(profile.tag);
  const [saving, setSaving] = useState(false);
  const n = name.trim();
  // friend code = username (11/12); also the sign-in name
  const acc = currentAccount();
  const [code, setCode] = useState(acc?.username ?? '');
  const codeDirty = !!acc && code !== acc.username;
  const nameDirty = n !== profile.name || tag !== profile.tag;
  const dirty = n.length > 0 && tag.length > 0 && (nameDirty || codeDirty);
  const save = async () => {
    if (!dirty || saving) return;
    if (codeDirty && !USERNAME_RE.test(code)) return Alert.alert(t('profile.codeInvalid'));
    setSaving(true);
    const r = nameDirty ? await checkNameTag(n, tag).catch(() => 'ok' as const) : 'ok';
    if (r === 'taken') {
      setSaving(false);
      return Alert.alert(t('profile.nameTagTaken'));
    }
    if (codeDirty) {
      const c = await changeUsername(code);
      if (c !== 'ok' && c !== 'same') {
        setSaving(false);
        return Alert.alert(t(c === 'taken' ? 'profile.codeTaken' : c === 'invalid' ? 'profile.codeInvalid' : 'profile.codeFailed'));
      }
    }
    setSaving(false);
    if (nameDirty) updateProfile({ name: n, tag });
  };

  // ---- pictures (the same flow as Library: pick, then the cover is cropped to the card's shape)
  const [menu, setMenu] = useState<ImageSlot | null>(null);
  const [cropImg, setCropImg] = useState<PickedImage | null>(null);
  const cropping = useRef(false);
  useEffect(() => {
    if (cropImg) return;
    if (cropping.current) {
      cropping.current = false;
      releasePortrait();
    }
  }, [cropImg]);
  const pick = (slot: ImageSlot, source: 'library' | 'camera') =>
    // iOS: wait until the menu is gone before the system picker opens, or it is refused
    new Promise((ok) => setTimeout(ok, Platform.OS === 'ios' ? 350 : 0))
      .then(() => holdPortrait())
      .then(() => pickProfileImage(slot, source, (img) => { cropping.current = !!img; setCropImg(img); }))
      .then((r) => {
        if (!cropping.current) releasePortrait();
        if (r === 'denied') Alert.alert(t('profile.takePhoto'), t('profile.cameraDenied'));
        else if (r === 'failed') Alert.alert(t(slot === 'avatar' ? 'profile.avatar' : 'profile.cover'), t('profile.failed'));
      });

  const selected = { borderColor: accent, borderWidth: 2 };
  const check = (
    <View style={[styles.check, { backgroundColor: accent, borderColor: theme.colors.bg }]}>
      <Ionicons name="checkmark" size={13} color={onAccent} />
    </View>
  );
  const Label = ({ k, right }: { k: StringKey; right?: string }) => (
    <View style={styles.label}>
      <Text style={{ color: text, fontSize: 16, fontWeight: '700' }}>{t(k)}</Text>
      {!!right && <Text style={{ color: textSecondary, fontSize: 13 }}>{right}</Text>}
    </View>
  );
  const frames = [null, ...ownedFrames()];

  return (
    <>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: pad.top + 8, paddingBottom: pad.bottom + pad.endPadding + 24, paddingHorizontal: 16 }}>
        <View style={styles.head}>
          <Tap kind="button" radius={22} onPress={goBack} hitSlop={8} accessibilityLabel={t('common.back')} style={styles.circle}>
            <FrostFill radius={22} />
            <Ionicons name="chevron-back" size={22} color={text} />
          </Tap>
          <Text style={{ color: text, fontSize: 20, fontWeight: '700' }}>{t('profile.editProfile')}</Text>
          <Tap kind="button" radius={20} onPress={save} disabled={!dirty || saving} accessibilityLabel={t('profile.save')} style={[styles.save, { backgroundColor: accent, opacity: dirty && !saving ? 1 : 0.4 }]}>
            <Text style={{ color: onAccent, fontSize: 15, fontWeight: '700' }}>{t('profile.save')}</Text>
          </Tap>
        </View>

        {/* the card as Library shows it; a card frame spills past its edges, so it gets room above and below */}
        <View pointerEvents="none" style={{ marginTop: hasCardFrame(frame) ? 44 : 12, marginBottom: hasCardFrame(frame) ? 48 : 8 }}>
          <ProfileHeroCard cover={profile.cover} wall={profile.wallColor} avatar={profile.avatar} avatarColor={profile.avatarColor} name={n || profile.name} tag={tag || profile.tag} stats={[]} rounds={[]} frame={frame} />
        </View>

        <Label k="profile.displayName" right={`${n.length} / ${NAME_MAX}`} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={[styles.field, { flex: 3, borderColor: line, backgroundColor: tileBg }]}>
            <TextInput value={name} onChangeText={(v) => setName(v.slice(0, NAME_MAX))} maxLength={NAME_MAX} placeholder={t('profile.displayName')} placeholderTextColor={textSecondary} returnKeyType="done" onSubmitEditing={save} style={{ flex: 1, color: text, fontSize: 17, fontWeight: '600' }} />
          </View>
          <View style={[styles.field, { flex: 2, borderColor: line, backgroundColor: tileBg }]}>
            <Text style={{ color: textSecondary, fontSize: 17, fontWeight: '600' }}>#</Text>
            <TextInput value={tag} onChangeText={(v) => setTag(cleanTag(v))} maxLength={TAG_MAX} autoCapitalize="none" autoCorrect={false} returnKeyType="done" onSubmitEditing={save} style={{ flex: 1, color: text, fontSize: 17, fontWeight: '600' }} />
          </View>
        </View>

        {acc && (
          <>
            <Label k="profile.code" right={`${code.length} / 20`} />
            <View style={[styles.field, { borderColor: line, backgroundColor: tileBg }]}>
              <Text style={{ color: textSecondary, fontSize: 17, fontWeight: '600' }}>zyx/</Text>
              <TextInput value={code} onChangeText={(v) => setCode(cleanUsername(v))} maxLength={20} autoCapitalize="none" autoCorrect={false} returnKeyType="done" onSubmitEditing={save} style={{ flex: 1, color: text, fontSize: 17, fontWeight: '600' }} />
            </View>
            <Text style={{ color: textSecondary, fontSize: 12.5, marginTop: 6, marginHorizontal: 4 }}>{t('profile.codeHint')}</Text>
          </>
        )}

        <Label k="profile.cover" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.stripIn}>
          <Tap kind="button" radius={16} onPress={() => setMenu('cover')} accessibilityLabel={t('profile.addCover')} style={[styles.banner, styles.add, { borderColor: line, backgroundColor: tileBg }]}>
            <Ionicons name="add" size={26} color={text} />
          </Tap>
          {!!profile.cover && (
            <View style={[styles.banner, selected]}>
              <Image source={{ uri: profile.cover }} resizeMode="cover" style={[StyleSheet.absoluteFill, { borderRadius: 14 }]} />
              {check}
            </View>
          )}
          {!!profile.cover && (
            <Tap kind="button" radius={16} onPress={() => removeProfileImage('cover')} accessibilityLabel={t('profile.remove')} style={[styles.banner, styles.add, { borderStyle: 'solid', borderColor: line, backgroundColor: tileBg }]}>
              <Ionicons name="trash-outline" size={20} color={textSecondary} />
            </Tap>
          )}
        </ScrollView>

        <Label k="profile.avatar" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.stripIn}>
          <Tap kind="button" radius={32} onPress={() => setMenu('avatar')} accessibilityLabel={t('profile.addAvatar')} style={[styles.round, styles.add, { borderColor: line, backgroundColor: tileBg }]}>
            <Ionicons name="add" size={24} color={text} />
          </Tap>
          <View style={[styles.round, selected, { backgroundColor: profile.avatarColor }]}>
            {profile.avatar ? <Image source={{ uri: profile.avatar }} style={[StyleSheet.absoluteFill, { borderRadius: 32 }]} /> : <Text style={{ color: '#FFFFFF', fontSize: 24, fontWeight: '700' }}>{initial}</Text>}
            {check}
          </View>
          {!!profile.avatar && (
            <Tap kind="button" radius={32} onPress={() => removeProfileImage('avatar')} accessibilityLabel={t('profile.remove')} style={[styles.round, styles.add, { borderStyle: 'solid', borderColor: line, backgroundColor: tileBg }]}>
              <Ionicons name="trash-outline" size={20} color={textSecondary} />
            </Tap>
          )}
        </ScrollView>

        {/* one frame = the ring of ornaments round the avatar; the two premium sets also frame the whole card */}
        {/* 20/12 (Tyson): the avatar frames row is hidden on this page for now; a frame already worn stays worn */}
        {FRAMES_ON && SHOW_FRAMES_ROW && (
        <>
        <Label k="frame.title" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.stripIn}>
          {frames.map((id) => {
            const on = frame === id;
            return (
              <View key={id ?? 'none'} style={{ alignItems: 'center' }}>
                <Tap kind="button" radius={20} onPress={() => wearFrame(id)} accessibilityLabel={id ? t(`frame.${id}` as StringKey) : t('alex.acc.none')} accessibilityState={{ selected: on }} style={[styles.frame, { borderColor: line, backgroundColor: tileBg }, on && selected]}>
                  <RingAvatar size={56} ring={null} frame={id} animated={on} uri={profile.avatar} color={profile.avatarColor} initial={initial} />
                  {on && check}
                </Tap>
                <Text numberOfLines={1} style={[styles.cap, { color: on ? text : textSecondary }]}>{id ? t(`frame.${id}` as StringKey) : t('alex.acc.none')}</Text>
                <Text style={{ color: accentText, fontSize: 11, height: 14 }}>{hasCardFrame(id) ? t('profile.withCard') : ''}</Text>
              </View>
            );
          })}
        </ScrollView>
        </>
        )}

        <Label k="profile.ring" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.stripIn}>
          {[null, ...BORDERS.map((b) => b.id)].map((id) => {
            const on = streak.border === id;
            const b = BORDERS.find((x) => x.id === id);
            const have = !id || streak.unlocked.includes(id);
            return (
              <View key={id ?? 'none'} style={{ alignItems: 'center' }}>
                <Tap kind="button" radius={20} disabled={!have} onPress={() => wearBorder(id)} accessibilityLabel={id ? t(`border.${id}` as StringKey) : t('alex.acc.none')} accessibilityState={{ selected: on, disabled: !have }} style={[styles.ring, { borderColor: line, backgroundColor: tileBg }, on && selected]}>
                  <View style={{ opacity: have ? 1 : 0.35 }}>
                    <RingAvatar size={52} ring={id} uri={profile.avatar} color={profile.avatarColor} initial={initial} />
                  </View>
                  {!have && <Ionicons name="lock-closed" size={16} color={text} style={{ position: 'absolute' }} />}
                  {on && check}
                </Tap>
                <Text numberOfLines={1} style={[styles.cap, { color: on ? text : textSecondary }]}>{id ? t(`border.${id}` as StringKey) : t('alex.acc.none')}</Text>
                <Text style={{ color: textSecondary, fontSize: 11, height: 14 }}>{!have && b ? t('streak.need', { n: b.days }) : ''}</Text>
              </View>
            );
          })}
        </ScrollView>
      </ScrollView>

      <CenterMenu
        visible={!!menu}
        title={t(menu === 'avatar' ? 'profile.addAvatar' : 'profile.addCover')}
        sub={t('profile.addFrom')}
        onClose={() => setMenu(null)}
        items={[
          { icon: 'images-outline', label: t('profile.fromPhotos'), run: () => menu && pick(menu, 'library') },
          { icon: 'camera-outline', label: t('profile.takePhoto'), run: () => menu && pick(menu, 'camera') },
        ]}
      />
      {cropImg && (
        <CoverCropper
          uri={cropImg.uri}
          imageWidth={cropImg.width}
          imageHeight={cropImg.height}
          aspect={Math.min(width, height) / COVER_H}
          onCancel={() => setCropImg(null)}
          onDone={async (rect) => {
            const r = await saveCroppedCover(cropImg, rect);
            setCropImg(null);
            if (r === 'failed') Alert.alert(t('profile.cover'), t('profile.failed'));
          }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  circle: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  save: { height: 40, paddingHorizontal: 20, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  label: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 28, marginBottom: 12, paddingHorizontal: 2 },
  field: { height: 52, borderRadius: 16, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 16 },
  strip: { marginHorizontal: -16 },
  stripIn: { paddingHorizontal: 16, paddingVertical: 4, gap: 12, alignItems: 'flex-start' },
  banner: { width: 112, height: 64, borderRadius: 16, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  round: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  add: { borderWidth: 1.5, borderStyle: 'dashed' },
  frame: { width: 104, height: 104, borderRadius: 20, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 84, height: 84, borderRadius: 20, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  cap: { fontSize: 12, fontWeight: '600', marginTop: 8, maxWidth: 104 },
  check: { position: 'absolute', right: -6, top: -6, width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
