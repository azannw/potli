import React, { useState } from 'react';
import { Alert, FlatList, View } from 'react-native';
import { C } from '../theme';
import { Field, Nav, Row, Screen, Sheet, T, Tabs, TextAction } from '../ui';
import { categoryInUse, deleteCategory, moveCategory, saveCategory, useBook } from '../book/store';
import type { Category, CatKind } from '../book/model';
import type { Props } from '../nav';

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
          <Row title={item.name} muted={item.hidden} sub={item.hidden ? 'Hidden' : undefined} chevron onPress={() => open(item)} last={i === list.length - 1} style={{ minHeight: 52 }} />
        )}
        ListFooterComponent={
          <T v="label" style={{ padding: 16, lineHeight: 18 }}>
            The Add screen shows the ones you use most first. Hidden ones stay on old entries.
          </T>
        }
      />
      <Sheet
        open={!!edit}
        onClose={() => setEdit(null)}
        title={current ? 'Category' : 'New category'}
        right={{ label: 'Save', onPress: save }}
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
          {current && inUse ? (
            <T v="sub" style={{ marginTop: 10, lineHeight: 18 }}>
              Entries use it, so it cannot be deleted. Hide it to keep it off the Add screen.
            </T>
          ) : null}
          {current ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 22, rowGap: 4, marginTop: 16 }}>
              <TextAction label="Move up" muted disabled={index <= 0} onPress={() => (keepName(), moveCategory(current.id, -1))} />
              <TextAction label="Move down" muted disabled={index >= list.length - 1} onPress={() => (keepName(), moveCategory(current.id, 1))} />
              <TextAction
                label={current.hidden ? 'Show' : 'Hide'}
                muted
                disabled={!current.hidden && visible <= 1}
                onPress={() => {
                  saveCategory({ ...current, name: canSave ? name.trim() : current.name, hidden: current.hidden ? undefined : true });
                  setEdit(null);
                }}
              />
              {!inUse ? (
                <TextAction
                  label="Delete"
                  danger
                  disabled={!current.hidden && visible <= 1}
                  onPress={() =>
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
                    ])
                  }
                />
              ) : null}
            </View>
          ) : null}
        </View>
      </Sheet>
    </Screen>
  );
}
