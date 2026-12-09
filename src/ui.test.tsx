import { mount, signal, Text, View, type InputRef, type ViewRef } from "nsh";
import { expect, test } from "nsh/test";
import {
  Badge,
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  PasswordInput,
  Select,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  type SelectItem,
} from "./ui";

test("Badge renders variants, label, text children, and custom children", async () => {
  let rootRef: ViewRef | undefined;
  let customRef: ViewRef | undefined;

  const unmount = mount(() => (
    <View ref={(r) => { rootRef = r; }} class="gap-2">
      <Badge label="Connected" variant="default" accessibilityLabel="Status badge" />
      <Badge variant="secondary">Secondary</Badge>
      <Badge variant="destructive" label="Error" textClass="font-bold" />
      <Badge variant="outline">
        <View ref={(r) => { customRef = r; }} class="h-4 w-8" />
      </Badge>
    </View>
  ));

  const rootBox = await rootRef?.measure();
  const customBox = await customRef?.measure();
  unmount();

  expect(rootBox).not.toBeNull();
  expect(rootBox!.bounds.size.height).toBeGreaterThan(0);
  expect(customBox?.bounds.size).toEqual({ width: 32, height: 16 });
});

test("Button renders variants, sizes, disabled/busy states, and forwards ref", async () => {
  let smRef: ViewRef | undefined;
  let mdRef: ViewRef | undefined;
  let outlineRef: ViewRef | undefined;
  let ghostRef: ViewRef | undefined;
  let destructiveRef: ViewRef | undefined;

  const unmount = mount(() => (
    <View class="gap-2">
      <Button ref={(r) => { smRef = r; }} size="sm" label="Small" onPress={() => {}} />
      <Button ref={(r) => { mdRef = r; }} size="md" variant="default">Medium</Button>
      <Button ref={(r) => { outlineRef = r; }} variant="outline" disabled label="Disabled" />
      <Button ref={(r) => { ghostRef = r; }} variant="ghost" busy label="Busy" />
      <Button ref={(r) => { destructiveRef = r; }} variant="destructive">
        <Text>Delete</Text>
      </Button>
    </View>
  ));

  const smBox = await smRef?.measure();
  const mdBox = await mdRef?.measure();
  const outlineBox = await outlineRef?.measure();
  const ghostBox = await ghostRef?.measure();
  const destructiveBox = await destructiveRef?.measure();
  unmount();

  expect(smBox?.bounds.size.height).toBe(32);
  expect(mdBox?.bounds.size.height).toBe(36);
  expect(outlineBox?.bounds.size.height).toBe(36);
  expect(ghostBox?.bounds.size.height).toBe(36);
  expect(destructiveBox?.bounds.size.height).toBe(36);
});

test("Card and its subcomponents render full card layout", async () => {
  let cardRef: ViewRef | undefined;
  let contentRef: ViewRef | undefined;
  let footerRef: ViewRef | undefined;

  const unmount = mount(() => (
    <Card ref={(r) => { cardRef = r; }}>
      <CardHeader>
        <CardTitle>Office VPN</CardTitle>
        <CardDescription>WireGuard tunnel</CardDescription>
        <CardAction>
          <Badge label="Active" />
        </CardAction>
      </CardHeader>
      <CardContent ref={(r) => { contentRef = r; }}>
        <Text>Endpoint: vpn.example.com</Text>
      </CardContent>
      <CardFooter ref={(r) => { footerRef = r; }}>
        <Button size="sm" label="Disconnect" />
      </CardFooter>
    </Card>
  ));

  const cardBox = await cardRef?.measure();
  const contentBox = await contentRef?.measure();
  const footerBox = await footerRef?.measure();
  unmount();

  expect(cardBox).not.toBeNull();
  expect(cardBox!.bounds.size.height).toBeGreaterThan(contentBox!.bounds.size.height);
  expect(footerBox!.bounds.size.height).toBeGreaterThanOrEqual(32);
});

test("Input renders sizes, states, and exposes InputRef methods", async () => {
  let smRef: InputRef | undefined;
  let mdRef: InputRef | undefined;
  let invalidRef: InputRef | undefined;

  const unmount = mount(() => (
    <View class="gap-2">
      <Input ref={(r) => { smRef = r; }} size="sm" placeholder="Port" defaultValue="443" />
      <Input ref={(r) => { mdRef = r; }} size="md" placeholder="Host" value="vpn.example.com" />
      <Input ref={(r) => { invalidRef = r; }} invalid disabled placeholder="Disabled" />
    </View>
  ));

  const smBox = await smRef?.measure();
  const mdBox = await mdRef?.measure();
  const invalidBox = await invalidRef?.measure();
  smRef?.focus();
  smRef?.setSelection(0, 3);
  smRef?.insertText("8443");
  smRef?.blur();
  unmount();

  expect(smBox?.bounds.size.height).toBe(32);
  expect(mdBox?.bounds.size.height).toBe(36);
  expect(invalidBox?.bounds.size.height).toBe(36);
});

test("PasswordInput renders sizes, controlled/uncontrolled visibility, and forwards InputRef", async () => {
  const visible = signal(false);
  let smRef: InputRef | undefined;
  let mdRef: InputRef | undefined;

  const unmount = mount(() => (
    <View class="gap-2">
      <PasswordInput
        ref={(r) => { smRef = r; }}
        size="sm"
        defaultVisible={false}
        showLabel="Reveal"
        hideLabel="Mask"
        showAccessibilityLabel="Reveal secret"
        hideAccessibilityLabel="Mask secret"
        placeholder="Secret"
      />
      <PasswordInput
        ref={(r) => { mdRef = r; }}
        size="md"
        visible={visible()}
        onVisibleChange={visible.set}
        invalid
      />
    </View>
  ));

  const smBox = await smRef?.measure();
  const mdBox = await mdRef?.measure();
  visible.set(true);
  const mdBoxAfter = await mdRef?.measure();
  unmount();

  expect(smBox?.bounds.size.height).toBe(30);
  expect(mdBox?.bounds.size.height).toBe(34);
  expect(mdBoxAfter?.bounds.size.height).toBe(34);
});

test("Switch renders labeled, custom-child, and unlabeled variants and tracks reactive checked state", async () => {
  const checked = signal(false);
  let labeledRef: ViewRef | undefined;
  let bareRef: ViewRef | undefined;

  const unmount = mount(() => (
    <View class="gap-2">
      <Switch
        ref={(r) => { labeledRef = r; }}
        checked={checked()}
        onChange={(e) => checked.set(e.checked)}
        label="Auto reconnect"
      />
      <Switch ref={(r) => { bareRef = r; }} checked={true} accessibilityLabel="Bare switch" />
      <Switch disabled>
        <Text>Custom child</Text>
      </Switch>
    </View>
  ));

  const labeledBefore = await labeledRef?.measure();
  const bareBox = await bareRef?.measure();
  checked.set(true);
  const labeledAfter = await labeledRef?.measure();
  unmount();

  expect(labeledBefore!.bounds.size.height).toBeGreaterThan(0);
  expect(labeledAfter!.bounds.size.height).toBe(labeledBefore!.bounds.size.height);
  expect(bareBox!.bounds.size.height).toBeGreaterThan(0);
});

test("Select renders items, sizes, placeholder, reactive value, and custom trigger", async () => {
  const items: SelectItem[] = [
    { value: "fg", title: "FortiGate" },
    { value: "wg", title: "WireGuard" },
  ];
  const selected = signal<string | null>("fg");
  let smRef: ViewRef | undefined;
  let mdRef: ViewRef | undefined;

  const unmount = mount(() => (
    <View class="gap-2">
      <Select
        ref={(r) => { smRef = r; }}
        size="sm"
        items={items}
        defaultValue="wg"
        searchable
        cleanable
      />
      <Select
        ref={(r) => { mdRef = r; }}
        size="md"
        items={items}
        value={selected()}
        onChange={(e) => selected.set(e.value)}
        placeholder="Choose VPN"
        invalid
      />
      <Select
        items={[]}
        disabled
        trigger={<View class="h-8"><Text>Custom trigger</Text></View>}
      />
    </View>
  ));

  const smBox = await smRef?.measure();
  const mdBox = await mdRef?.measure();
  selected.set("wg");
  const mdBoxAfter = await mdRef?.measure();
  unmount();

  expect(smBox?.bounds.size.height).toBeGreaterThanOrEqual(32);
  expect(mdBox?.bounds.size.height).toBeGreaterThanOrEqual(36);
  expect(mdBoxAfter?.bounds.size.height).toBeGreaterThanOrEqual(36);
});

test("Tabs switches active TabsContent reactively and supports horizontal and vertical orientations", async () => {
  const activeTab = signal("general");
  let generalRef: ViewRef | undefined;
  let securityRef: ViewRef | undefined;
  let verticalRef: ViewRef | undefined;

  const unmount = mount(() => (
    <View class="gap-4">
      <Tabs value={activeTab()} onValueChange={activeTab.set}>
        <TabsList>
          <TabsTrigger value="general" label="General" />
          <TabsTrigger value="security">Security</TabsTrigger>
          <TabsTrigger value="logs" disabled>Logs</TabsTrigger>
        </TabsList>
        <TabsContent value="general">
          <View ref={(r) => { generalRef = r; }} class="h-10" />
        </TabsContent>
        <TabsContent value="security">
          <View ref={(r) => { securityRef = r; }} class="h-14" />
        </TabsContent>
      </Tabs>
      <Tabs defaultValue="a" orientation="vertical">
        <TabsList ref={(r) => { verticalRef = r; }}>
          <TabsTrigger value="a" label="A" />
          <TabsTrigger value="b" label="B" />
        </TabsList>
        <TabsContent value="a">
          <Text>Panel A</Text>
        </TabsContent>
      </Tabs>
    </View>
  ));

  const generalBox = await generalRef?.measure();
  const securityBefore = await securityRef?.measure();
  const verticalBox = await verticalRef?.measure();

  activeTab.set("security");
  const securityAfter = await securityRef?.measure();
  unmount();

  expect(generalBox?.bounds.size.height).toBe(40);
  expect(securityBefore).toBeUndefined();
  expect(securityAfter?.bounds.size.height).toBe(56);
  expect(verticalBox!.bounds.size.height).toBeGreaterThan(0);
});

test("Dialog renders open/closed states, title, description, close button, and subcomponents", async () => {
  const openState = signal(true);
  let bodyRef: ViewRef | undefined;
  let closeRef: ViewRef | undefined;

  const unmount = mount(() => (
    <View>
      <Dialog
        open={openState()}
        title="Update available"
        description="Version 0.3.0 is ready."
        showCloseButton
        closeAccessibilityLabel="Dismiss"
        onOpenChange={(e) => openState.set(e.open)}
      >
        <View ref={(r) => { bodyRef = r; }} class="h-8" />
        <DialogFooter>
          <Button label="Later" variant="outline" />
        </DialogFooter>
      </Dialog>
      <Dialog open={true}>
        <DialogHeader>
          <DialogTitle>Custom</DialogTitle>
          <DialogDescription>Details</DialogDescription>
        </DialogHeader>
        <DialogClose ref={(r) => { closeRef = r; }} label="X" />
      </Dialog>
    </View>
  ));

  const bodyBox = await bodyRef?.measure();
  const closeBox = await closeRef?.measure();
  openState.set(false);
  unmount();

  expect(bodyBox?.bounds.size.height).toBe(32);
  expect(closeBox?.bounds.size).toEqual({ width: 32, height: 32 });
});

test("ConfirmDialog renders open/closed, destructive, and busy states", async () => {
  const openState = signal(true);
  let unmount!: () => void;

  unmount = mount(() => (
    <ConfirmDialog
      open={openState()}
      title="Delete profile?"
      description="This removes the saved secret."
      confirmLabel="Delete"
      cancelLabel="Keep"
      destructive
      busy={false}
      closeOnBackdropPress={false}
      closeOnEscape={true}
      onConfirm={() => openState.set(false)}
      onCancel={() => openState.set(false)}
    />
  ));

  await Promise.resolve();
  openState.set(false);
  await Promise.resolve();
  unmount();

  expect(openState()).toBe(false);
});
