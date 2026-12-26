import React from "react";
import { parseFormattedExamText } from "../utils/formatExamText";

function renderNodes(nodes, keyPrefix = "ft") {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    if (node.type === "text") {
      return <React.Fragment key={key}>{node.value}</React.Fragment>;
    }
    if (node.type === "br") {
      return <br key={key} />;
    }
    if (node.type === "u") {
      return (
        <u key={key} className="underline decoration-2 underline-offset-2">
          {renderNodes(node.children, key)}
        </u>
      );
    }
    if (node.type === "b") {
      return (
        <strong key={key} className="font-bold">
          {renderNodes(node.children, key)}
        </strong>
      );
    }
    if (node.type === "i") {
      return (
        <em key={key} className="italic">
          {renderNodes(node.children, key)}
        </em>
      );
    }
    return null;
  });
}

export default function FormattedExamText({ text, className = "" }) {
  const nodes = parseFormattedExamText(text);
  if (!nodes.length) return null;
  if (className) {
    return <span className={className}>{renderNodes(nodes)}</span>;
  }
  return <>{renderNodes(nodes)}</>;
}
