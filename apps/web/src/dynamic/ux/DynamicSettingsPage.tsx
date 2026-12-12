import { useAtomValue } from "@effect/atom-react";
import {
  type DynamicCapability,
  DYNAMIC_DEFAULT_POLICY,
  type DynamicPolicyDecision,
} from "@t3tools/contracts";
import { T, useGT, useMessages, Var } from "gt-react";

import { SettingsPageContainer, SettingsSection } from "../../components/settings/settingsLayout";
import { Button } from "../../components/ui/button";
import { Kbd, KbdGroup } from "../../components/ui/kbd";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import { Switch } from "../../components/ui/switch";
import { useEnvironmentThemeDefinitions } from "../../hooks/useEnvironmentTheme";
import { isMacPlatform } from "../../lib/utils";
import { DynamicMotionSetting, useDynamicMotionSetting } from "../motion/preference";
import {
  CAPABILITY_DESCRIPTIONS,
  CAPABILITY_LABELS,
  CAPABILITY_ORDER,
  MOTION_SETTING_LABELS,
  POLICY_LABELS,
} from "./copy";
import { DynamicSettingsRow } from "./DynamicSettingsRow";
import { DynamicSuppress } from "../slots/DynamicSuppress";
import { enterDynamicSafeMode, exitDynamicSafeMode } from "../startDynamicUi";
import { liveIndexAtom, safeModeAtom } from "../store";
import { orderViews } from "./logic";
import {
  APPEARANCE_SETTINGS_PATH,
  DYNAMIC_VIEWS_PATH,
  modDetailHref,
  useDynamicNavigate,
} from "./navigation";
import { useDynamicActions } from "./useDynamicActions";
import { requestDynamicWalkthrough } from "../walkthrough/logic";

const POLICY_DECISIONS: ReadonlyArray<DynamicPolicyDecision> = ["allow", "ask", "block"];
const MOTION_SETTINGS = DynamicMotionSetting.literals;

function PanicKeys() {
  const mac = typeof navigator !== "undefined" && isMacPlatform(navigator.platform);
  return mac ? (
    <KbdGroup>
      <Kbd>⌘</Kbd>
      <Kbd>⌥</Kbd>
      <Kbd>⇧</Kbd>
      <Kbd>.</Kbd>
    </KbdGroup>
  ) : (
    <KbdGroup>
      <Kbd>Ctrl</Kbd>
      <Kbd>Alt</Kbd>
      <Kbd>Shift</Kbd>
      <Kbd>.</Kbd>
    </KbdGroup>
  );
}

function SafetySection() {
  const gt = useGT();
  const index = useAtomValue(liveIndexAtom);
  const safeMode = useAtomValue(safeModeAtom);
  const actions = useDynamicActions();
  const disabled = index === null || !actions.canWrite;
  return (
    <SettingsSection id="safety" title={gt`Safety`}>
      <DynamicSettingsRow
        title={gt`Mods in this window`}
        description={gt`Turn off to run this window without mods until it reloads. Other windows and the saved views do not change.`}
        control={
          <Switch
            checked={!safeMode.active}
            onCheckedChange={(checked) =>
              checked ? exitDynamicSafeMode() : enterDynamicSafeMode("user")
            }
            aria-label={gt`Mods in this window`}
          />
        }
      />
      <DynamicSettingsRow
        title={gt`Run mods`}
        description={gt`Turn off to stop every mod in every window connected to this machine. Your mods and views are kept.`}
        control={
          <Switch
            checked={index?.modsEnabled ?? true}
            disabled={disabled}
            onCheckedChange={(checked) => void actions.setModsEnabled(Boolean(checked))}
            aria-label={gt`Run mods`}
          />
        }
      />
      <DynamicSettingsRow
        title={gt`Allow agents to change the interface`}
        description={gt`When off, agents can still read the mod guide but cannot add, change or remove mods.`}
        control={
          <Switch
            checked={index?.agentsMayChangeUi ?? true}
            disabled={disabled}
            onCheckedChange={(checked) => void actions.setAgentsMayChangeUi(Boolean(checked))}
            aria-label={gt`Allow agents to change the interface`}
          />
        }
      />
      <DynamicSettingsRow
        title={gt`Walkthrough`}
        description={gt`See how a mod is added, kept, and undone.`}
        control={
          <Button size="xs" variant="outline" onClick={() => requestDynamicWalkthrough()}>
            {gt`Start Walkthrough`}
          </Button>
        }
      />
      <DynamicSettingsRow
        title={gt`Turn off every mod at once`}
        description={
          <T>
            Press <Var>{<PanicKeys />}</Var> anywhere in Dynamic. It works even when a mod hides
            everything else.
          </T>
        }
      />
    </SettingsSection>
  );
}

function PermissionsSection() {
  const gt = useGT();
  const m = useMessages();
  const index = useAtomValue(liveIndexAtom);
  const actions = useDynamicActions();
  const navigate = useDynamicNavigate();
  const disabled = index === null || !actions.canWrite;
  const decisionFor = (capability: DynamicCapability): DynamicPolicyDecision =>
    index?.policies.capabilities[capability] ?? DYNAMIC_DEFAULT_POLICY.local[capability];
  const modOverrides = Object.entries(index?.policies.mods ?? {}).filter(
    ([, decisions]) => Object.keys(decisions).length > 0,
  );
  return (
    <SettingsSection
      id="permissions"
      title={gt`Permissions`}
      description={gt`Mods run inside Dynamic with full access. These settings prevent accidents; they are not a sandbox. Until you choose, mods made here may do everything and imported mods ask before using the network or app internals. A mod's own choice wins over these.`}
    >
      {CAPABILITY_ORDER.map((capability) => (
        <DynamicSettingsRow
          key={capability}
          title={m(CAPABILITY_LABELS[capability])}
          description={m(CAPABILITY_DESCRIPTIONS[capability])}
          control={
            <Select
              value={decisionFor(capability)}
              onValueChange={(decision) => {
                if (decision !== null) void actions.setPolicy(capability, decision);
              }}
            >
              <SelectTrigger
                size="sm"
                className="w-full sm:w-28"
                disabled={disabled}
                aria-label={m(CAPABILITY_LABELS[capability])}
              >
                <SelectValue>
                  {(decision: DynamicPolicyDecision) => m(POLICY_LABELS[decision])}
                </SelectValue>
              </SelectTrigger>
              <SelectPopup align="end" alignItemWithTrigger={false}>
                {POLICY_DECISIONS.map((decision) => (
                  <SelectItem key={decision} hideIndicator value={decision}>
                    {m(POLICY_LABELS[decision])}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          }
        />
      ))}
      {modOverrides.map(([modId, decisions]) => {
        const name = index?.library.find((mod) => mod.id === modId)?.name ?? modId;
        return (
          <DynamicSettingsRow
            key={modId}
            title={name}
            description={gt`Has its own choices for ${{
              capabilities: Object.keys(decisions)
                .map((capability) => m(CAPABILITY_LABELS[capability as DynamicCapability]))
                .join(", "),
            }}`}
            control={
              <Button
                size="xs"
                variant="outline"
                onClick={() => navigate(`${modDetailHref(modId)}#permissions`)}
              >
                <T>Edit</T>
              </Button>
            }
          />
        );
      })}
    </SettingsSection>
  );
}

function MotionSection() {
  const gt = useGT();
  const m = useMessages();
  const [setting, setSetting] = useDynamicMotionSetting();
  return (
    <SettingsSection id="motion" title={gt`Motion`}>
      <DynamicSettingsRow
        title={gt`Changes arriving`}
        description={gt`Full lets new items condense into place. Reduced fades them in. Off shows them at once. Saved on this device; Reduce Motion in your system settings always wins.`}
        control={
          <Select
            value={setting}
            onValueChange={(next) => {
              if (next !== null) setSetting(next);
            }}
          >
            <SelectTrigger size="sm" className="w-full sm:w-28" aria-label={gt`Changes arriving`}>
              <SelectValue>
                {(value: DynamicMotionSetting) => m(MOTION_SETTING_LABELS[value])}
              </SelectValue>
            </SelectTrigger>
            <SelectPopup align="end" alignItemWithTrigger={false}>
              {MOTION_SETTINGS.map((value) => (
                <SelectItem key={value} hideIndicator value={value}>
                  {m(MOTION_SETTING_LABELS[value])}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        }
      />
    </SettingsSection>
  );
}

function ThemeSection() {
  const gt = useGT();
  const index = useAtomValue(liveIndexAtom);
  const themes = useEnvironmentThemeDefinitions();
  const navigate = useDynamicNavigate();
  const themed =
    index === null ? [] : orderViews(index.views).filter((view) => view.themeId !== undefined);
  return (
    <SettingsSection
      id="theme"
      title={gt`Brand and theme`}
      headerAction={
        <Button size="xs" variant="outline" onClick={() => navigate(APPEARANCE_SETTINGS_PATH)}>
          <T>Open Appearance</T>
        </Button>
      }
    >
      {themed.length === 0 ? (
        <DynamicSettingsRow
          title={gt`Views use the current theme`}
          description={gt`A view can carry its own theme. Switching to it then applies that theme too.`}
          control={
            <Button size="xs" variant="ghost" onClick={() => navigate(DYNAMIC_VIEWS_PATH)}>
              <T>Open Views</T>
            </Button>
          }
        />
      ) : (
        themed.map((view) => (
          <DynamicSettingsRow
            key={view.id}
            title={view.name}
            description={themes.find((theme) => theme.id === view.themeId)?.label ?? view.themeId}
          />
        ))
      )}
    </SettingsSection>
  );
}

/** Settings, Dynamic: safety switches, permissions, motion and per-view themes (ENGINE_SPEC §11). */
export function DynamicSettingsPage() {
  return (
    <DynamicSuppress>
      <SettingsPageContainer>
        <SafetySection />
        <PermissionsSection />
        <MotionSection />
        <ThemeSection />
      </SettingsPageContainer>
    </DynamicSuppress>
  );
}
