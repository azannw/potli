import React, { useState } from 'react';
import { Alert, FlatList, View } from 'react-native';
import { C } from '../theme';
import { Field, Icon, IconBtn, Nav, Row, Screen, Sheet, T, Tabs, toast } from '../ui';
import { categoryInUse, deleteCategory, moveCategory, saveCategory, useBook } from '../book/store';
import type { Category, CatKind } from '../book/model';
import type { Props } from '../nav';

const actStyle = { width: 56, height: 48, borderRadius: 14, backgroundColor: C.s2 };
// Each button has its word under it: an icon alone left people guessing.
const actCol = { alignItems: 'center' as const, gap: 6 };

export default function Categories({ navigation, route }: Props<'Categories'>) {
  const book = useBook();
  const [kind, setKind] = useState<CatKind>(route.params?.kind ?? 'expense');
  const [edit, setEdit] = useState<Category | 'new' | null>(null);
  const [name, setName] = useState('');

  const list = book.cats.filter((c) => c.kind === kind);
  const visible = list.filter((c) => !c.hidden).length;
  const current = edit && edit !== 'new' ? book.cats.find((c) => c.id === edit.id) : undefined;
  const taken = list.some((c) => c.id !== current?.id && c.name.trim().toLowerCase() === name.trim().toLowerCase());
  const canSave = !!name.trim() && !taken;

  const open = (c: Category | 'new') => {
    setName(c === 'new' ? '' : c.name);
    setEdit(c);
  };

  const save = () => {
    if (!canSave) return;
    if (current) saveCategory({ ...current, name: name.trim() });
    else saveCategory({ name: name.trim(), kind });
    setEdit(null);
  };

  const index = current ? list.findIndex((c) => c.id === current.id) : -1;
  /** A typed new name is kept when another action is used first. */
  const keepName = () => {
    if (current && canSave && name.trim() !== current.name) saveCategory({ ...current, name: name.trim() });
  };
  const inUse = current ? categoryInUse(current.id) : false;

  return (
    <Screen>
      <Nav back={() => navigation.goBack()} title="Categories" right={[{ icon: 'plus', a11y: 'New category', onPress: () => open('new') }]} />
      <Tabs
        tabs={[
          { key: 'expense', label: 'Expense' },
          { key: 'income', label: 'Income' },
        ]}
        value={kind}
        onChange={setKind}
      />
      <FlatList
        data={list}
        keyExtractor={(c) => c.id}
        renderItem={({ item, index: i }) => (
          <Row
            title={item.name}
            muted={item.hidden}
            right={item.hidden ? <Icon name="eyeOff" size={17} color={C.fg3} /> : undefined}
            a11y={item.hidden ? `${item.name}, hidden` : item.name}
            chevron
            onPress={() => open(item)}
            last={i === list.length - 1}
            style={{ minHeight: 52 }}
          />
        )}
      />
      <Sheet
        open={!!edit}
        onClose={() => setEdit(null)}
        title={current ? 'Category' : 'New category'}
        right={{ icon: 'ok', a11y: 'Save', primary: true, disabled: !canSave, onPress: save }}
        keyboard>
        <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
          <Field
            value={name}
            onChangeText={setName}
            placeholder="Name"
            maxLength={24}
            focusDelay={current ? undefined : 350}
            returnKeyType="done"
            onSubmitEditing={save}
            accessibilityLabel="Category name"
          />
          {taken ? (
            <T v="sub" style={{ color: C.warn, marginTop: 6 }}>
              There is already one with this name
            </T>
          ) : null}
          {current ? (
            <>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
                <View style={actCol}>
                <IconBtn
                  icon="arrowUp"
                  kind="tile"
                  a11y="Move up"
                  disabled={index <= 0}
                  dim={index <= 0}
                  style={actStyle}
                  onPress={() => (keepName(), moveCategory(current.id, -1))}
                />
                  <T v="label">Up</T>
                </View>
                <View style={actCol}>
                <IconBtn
                  icon="arrowDown"
                  kind="tile"
                  a11y="Move down"
                  disabled={index >= list.length - 1}
                  dim={index >= list.length - 1}
                  style={actStyle}
                  onPress={() => (keepName(), moveCategory(current.id, 1))}
                />
                  <T v="label">Down</T>
                </View>
                <View style={actCol}>
                <IconBtn
                  icon={current.hidden ? 'eye' : 'eyeOff'}
                  kind="tile"
                  a11y={current.hidden ? 'Show' : 'Hide'}
                  dim={!current.hidden && visible <= 1}
                  style={actStyle}
                  onPress={() => {
                    if (!current.hidden && visible <= 1) return toast('Keep at least one showing');
                    saveCategory({ ...current, name: canSave ? name.trim() : current.name, hidden: current.hidden ? undefined : true });
                    setEdit(null);
                  }}
                />
                  <T v="label">{current.hidden ? 'Show' : 'Hide'}</T>
                </View>
                <View style={actCol}>
                <IconBtn
                  icon="trash"
                  kind="tile"
                  a11y={inUse ? 'Delete, not possible while entries use it' : 'Delete'}
                  color={inUse ? C.fg3 : C.warn}
                  dim={inUse || (!current.hidden && visible <= 1)}
                  style={actStyle}
                  onPress={() => {
                    // Dim, not dead: a tap says why it cannot go.
                    if (inUse) return toast('In use. Hide it instead.');
                    if (!current.hidden && visible <= 1) return toast('Keep at least one showing');
                    Alert.alert(`Delete ${current.name}?`, 'No entries use it, so nothing else changes.', [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Delete',
                        style: 'destructive',
                        onPress: () => {
                          deleteCategory(current.id);
                          setEdit(null);
                        },
                      },
                    ]);
                  }}
                />
                  <T v="label">Delete</T>
                </View>
              </View>
            </>
          ) : null}
        </View>
      </Sheet>
    </Screen>
  );
}
