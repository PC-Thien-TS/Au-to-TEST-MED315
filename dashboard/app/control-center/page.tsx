import { ControlCenter } from "@/components/control-center";
import { getControlCenterMetadata } from "@/lib/control-center/metadata";

export default function ControlCenterPage() {
  return <ControlCenter tests={getControlCenterMetadata()} />;
}
