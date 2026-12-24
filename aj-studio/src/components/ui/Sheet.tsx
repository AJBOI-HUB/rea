import React from 'react';
import {Modal, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle} from 'react-native';
import {colors, font, radius, spacing} from '../../theme';
import {Icon, type IconName} from './Icon';

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  scrollable?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Sheet({visible, onClose, title, subtitle, children, scrollable, style}: SheetProps) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, style]}>
          <View style={styles.handle} />
          {title ? (
            <View style={styles.header}>
              <View style={{flex: 1}}>
                <Text style={styles.title}>{title}</Text>
                {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
              </View>
              <Pressable onPress={onClose} hitSlop={10} style={styles.close}>
                <Icon name="close" size={18} color={colors.textMuted} />
              </Pressable>
            </View>
          ) : null}
          {scrollable ? (
            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
              {children}
            </ScrollView>
          ) : (
            <View style={styles.content}>{children}</View>
          )}
        </View>
      </View>
    </Modal>
  );
}

export interface SheetAction {
  label: string;
  icon?: IconName;
  description?: string;
  destructive?: boolean;
  disabled?: boolean;
  onPress: () => void;
}

export function ActionSheet({
  visible,
  onClose,
  title,
  actions,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  actions: SheetAction[];
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      {actions.map(action => (
        <Pressable
          key={action.label}
          accessibilityRole="button"
          disabled={action.disabled}
          onPress={() => {
            action.onPress();
            onClose();
          }}
          style={({pressed}) => [styles.action, pressed && styles.pressed, action.disabled && styles.disabled]}
        >
          {action.icon ? (
            <View style={[styles.actionIcon, action.destructive && styles.actionIconDanger]}>
              <Icon
                name={action.icon}
                size={18}
                color={action.destructive ? colors.danger : colors.gold}
              />
            </View>
          ) : null}
          <View style={{flex: 1}}>
            <Text style={[styles.actionLabel, action.destructive && styles.actionLabelDanger]}>
              {action.label}
            </Text>
            {action.description ? <Text style={styles.actionDescription}>{action.description}</Text> : null}
          </View>
          <Icon name="chevron-right" size={16} color={colors.textDim} />
        </Pressable>
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, justifyContent: 'flex-end'},
  backdrop: {position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.overlay},
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomWidth: 0,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    maxHeight: '82%',
  },
  handle: {
    alignSelf: 'center',
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  header: {flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, marginBottom: spacing.sm},
  title: {color: colors.text, fontSize: font.sizes.title, fontWeight: font.weights.bold},
  subtitle: {color: colors.textMuted, fontSize: font.sizes.small, marginTop: 2, lineHeight: 18},
  close: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceHigh,
  },
  content: {paddingTop: spacing.xs},
  scrollContent: {paddingTop: spacing.xs, paddingBottom: spacing.xl},
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  pressed: {opacity: 0.6},
  disabled: {opacity: 0.4},
  actionIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.goldSoft,
  },
  actionIconDanger: {backgroundColor: colors.dangerSoft},
  actionLabel: {color: colors.text, fontSize: font.sizes.body, fontWeight: font.weights.semibold},
  actionLabelDanger: {color: colors.danger},
  actionDescription: {color: colors.textDim, fontSize: font.sizes.small, marginTop: 2},
});
